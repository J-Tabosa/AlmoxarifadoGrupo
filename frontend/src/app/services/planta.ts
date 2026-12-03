import { MODO_API } from '../core/modo-api';
import { ApiService } from '../core/api.service';
import { ItensService } from './itens.service';
import { LocalizacaoModel } from '../models/localizacao.model';
import { mensagemErro } from '../core/app-error';
import { catchError, finalize, forkJoin, map, of, tap, throwError, timeout, Observable } from 'rxjs';
import { Injectable, inject } from '@angular/core';
import { BancoLocalService } from '../core/banco-local.service';

export type Busca = 'all' | 'name' | 'id' | 'category';
export type Situacao = 'good' | 'low' | 'empty' | 'review' | 'critical';

export interface Material {
    code: string;
    name: string;
    category: string;
    unit: string;
    stock: number;
    min: number;
    ativo?: boolean;
}

export interface Conteudo {
    level: number;
    position: number;
    itemCode: string;
    qty: number;
    minimoLocal?: number;
    idLocalizacao?: number;
}

export interface Posicao {
    idlocalizacao: number;
    r: number;
    c: number;
    blocked: boolean;
    review: boolean;
    shelfCount?: number;
    descricao?: string;
    contents: Conteudo[];
}

export interface Grupo {
    key: string;
    numero?: number;
    name: string;
    rows: number;
    cols: number;
    slots: Posicao[];
    // Posições fora das dimensões atuais conservam seus IDs ao ampliar novamente.
    archived: Posicao[];
}

export interface CamposEstante {
    nome: boolean;
    id: boolean;
    quantidade: boolean;
}

export interface Estado {
    groups: Grupo[];
    nextId: number;
    defaultShelfCount: number;
    defaultPositionCount?: number;
    nextGroupNumber?: number;
    activeKey: string;
    showBlocked?: boolean;
    camposEstante?: CamposEstante;
}

/** Estado demonstrativo compartilhado entre Painel e Configurações.
 * A API substituirá a persistência local quando os controllers estiverem prontos.
 */
@Injectable({ providedIn: 'root' })
export class PlantaService {
    private readonly storageKey = 'pqn-angular-planta-v1';
    readonly modoApi = inject(MODO_API);
    private readonly banco = this.modoApi ? null : inject(BancoLocalService);
    private readonly api = this.modoApi ? inject(ApiService) : null;
    private readonly itensApi = this.modoApi ? inject(ItensService) : null;
    revisaoBanco = 0;
    prontoBanco = false;
    salvandoBanco = false;
    erroBanco = '';
    locaisBanco: LocalizacaoModel[] = [];
    locaisSemMapa: LocalizacaoModel[] = [];
    private idsInventario = new Set<number>();
    private estantesAuditadas = new Set<number>();

    get plantaGerada(): boolean { return !this.modoApi || this.revisaoBanco > 0; }

    estadoCopia(): Estado { return JSON.parse(JSON.stringify(this.state)) as Estado; }
    restaurar(estado: Estado): void { this.state = estado; }

    carregarBanco(): Observable<boolean> {
        if (!this.api || !this.itensApi) return of(true);
        this.prontoBanco = false; this.erroBanco = '';
        return forkJoin({
            config: this.api.get<{ revisao: number; planta: Estado | null; inventarios: number[] }>('Planta'),
            itens: this.itensApi.listar(), locais: this.itensApi.listarLocalizacoes()
        }).pipe(timeout(20000), map(({config,itens,locais}) => {
            const estado = config.planta ?? this.load() ?? this.createInitial();
            const anterior = this.state.activeKey;
            this.state = { ...estado, activeKey: estado.groups.some(g => g.key === anterior) ? anterior : estado.activeKey, groups: estado.groups.map(g => ({
                ...g, slots: g.slots.map(s => ({ ...s, review: false, contents: [] })),
                archived: g.archived.map(s => ({ ...s, review: false, contents: [] }))
            })) };
            this.revisaoBanco = config.revisao;
            this.locaisBanco = locais;
            this.idsInventario = new Set(config.inventarios);
            this.estantesAuditadas.clear();
            this.materials.splice(0,this.materials.length,...itens.map(item => ({
                code: 'ITEM-' + item.idItem, name: item.descricaoItem, category: item.categoria?.tipo ?? '',
                unit: item.unidade, stock: item.saldoTotal ?? 0, min: item.iMinimo ?? 0, ativo: item.statusIt === 'A'
            })));
            const mapped = new Set<number>();
            const saldosPorLocal = new Map<number, NonNullable<typeof itens[number]['estoques']>>();
            for (const item of itens) for (const e of item.estoques ?? []) {
                const saldos = saldosPorLocal.get(e.idLocalizacao) ?? [];
                saldos.push(e);
                saldosPorLocal.set(e.idLocalizacao,saldos);
            }
            for (const l of locais) {
                if (l.statusL !== 'A' || !this.plantaGerada) continue;
                const g = this.grupoDoLocal(l);
                const s = g?.slots.find(s => s.idlocalizacao === l.idEstante && !s.blocked);
                if (!s || !l.prateleira || !l.posicaoInterna || l.prateleira > this.shelfCount(s)) continue;
                mapped.add(l.idLocalizacao);
                if (this.idsInventario.has(l.idLocalizacao)) this.estantesAuditadas.add(s.idlocalizacao);
                for (const e of saldosPorLocal.get(l.idLocalizacao) ?? []) {
                    // Mesmo vínculo zerado protege a localização de remoção.
                    s.contents.push({ level: l.prateleira, position: l.posicaoInterna, itemCode: 'ITEM-' + e.idItem, qty: e.saldo, minimoLocal: e.eMinimo, idLocalizacao: l.idLocalizacao });
                }
            }
            this.locaisSemMapa = locais.filter(l => l.statusL === 'A' && !mapped.has(l.idLocalizacao));
            this.prontoBanco = true;
            return true;
        }), catchError(e => {
            this.erroBanco = mensagemErro(e); this.revisaoBanco = 0; this.locaisBanco = []; this.locaisSemMapa = [];
            this.materials.splice(0); this.idsInventario.clear(); this.estantesAuditadas.clear();
            this.state = this.createInitial();
            return of(true);
        }));
    }

    salvarBanco(): Observable<void> {
        if (!this.api) return of(undefined);
        if (!this.prontoBanco || this.salvandoBanco) return throwError(() => new Error('A planta não está disponível para salvar.'));
        this.salvandoBanco = true;
        const planta = this.estadoCopia();
        planta.groups.forEach((g,i) => { g.numero ??= i + 1; });
        planta.nextGroupNumber ??= Math.max(...planta.groups.map(g => g.numero!)) + 1;
        planta.defaultPositionCount ??= this.defaultPositionCount;
        for (const g of planta.groups) for (const s of [...g.slots,...g.archived]) {
            s.contents = []; s.review = false;
        }
        return this.api.put<{revisao: number}>('Planta', { revisao: this.revisaoBanco, planta }).pipe(
            tap(r => {
                this.revisaoBanco = r.revisao; this.avisoPersistencia = '';
                this.state.defaultPositionCount = planta.defaultPositionCount;
                this.state.nextGroupNumber = planta.nextGroupNumber;
                this.state.groups.forEach((g,i) => { g.numero = planta.groups[i].numero; });
            }),
            map((): void => {}), finalize(() => this.salvandoBanco = false)
        );
    }

    grupoDoLocal(l: LocalizacaoModel): Grupo | undefined {
        return l.grupoKey != null
            ? this.groups.find(g => g.key === l.grupoKey)
            : l.idEstante != null ? this.groups.find(g => g.numero === Number(l.sala)) : undefined;
    }

    localFisico(grupoKey: string, idEstante: number, prateleira: number, posicao: number): LocalizacaoModel | undefined {
        return this.locaisBanco.find(l => l.statusL === 'A' && this.grupoDoLocal(l)?.key === grupoKey && l.idEstante === idEstante &&
            l.prateleira === prateleira && l.posicaoInterna === posicao);
    }


    /** O inventário congela a geometria para preservar as posições selecionadas. */
    private inventarioEmAndamento(): boolean {
        if (this.modoApi) return !this.prontoBanco || this.salvandoBanco || this.idsInventario.size > 0;
        let ativo = false;
        this.banco!.ler(d => (d.inventarios ?? []).some(i => i.status === 'em_andamento'))
            .subscribe({ next: valor => ativo = valor });
        return ativo;
    }

    private bloqueioInventario(): string {
        return this.inventarioEmAndamento()
            ? 'Não é possível alterar a planta enquanto um inventário estiver em andamento.'
            : '';
    }
    readonly materials: Material[] = [];
    private state: Estado;
    avisoPersistencia = '';

    constructor() {
        this.state = this.modoApi ? this.createInitial() : this.load() ?? this.createInitial();
        if (!this.modoApi) { this.removeDemoData(); this.refreshStock(); }
        try {
            document.body.classList.toggle('dark', localStorage.getItem('pqn-angular-tema') === 'dark');
        } catch { /* O tema padrão permanece disponível. */ }
    }

    get groups(): Grupo[] { return this.state.groups; }
    get defaultShelfCount(): number { return this.state.defaultShelfCount; }
    get defaultPositionCount(): number { return this.state.defaultPositionCount ??
        this.locaisBanco.reduce((maior,l) => l.statusL === 'A' && l.idEstante != null && l.grupoKey == null
            ? Math.max(maior,l.posicaoInterna ?? 0) : maior, 5); }
    get precisaGerarPosicoes(): boolean { return this.modoApi && this.state.defaultPositionCount == null; }

    // Preferência visual global: não altera a planta nem os IDs das posições.
    get showBlocked(): boolean { return this.state.showBlocked === true; }

    setShowBlocked(show: boolean): void {
        this.state.showBlocked = show;
        this.persist();
    }
    // Preferências independentes; registros antigos mantêm a visualização completa.
    get camposEstante(): CamposEstante {
        const campos = this.state.camposEstante;
        return { nome: campos?.nome !== false, id: campos?.id !== false, quantidade: campos?.quantidade !== false };
    }

    setCampoEstante(campo: keyof CamposEstante, exibir: boolean): void {
        this.state.camposEstante = { ...this.camposEstante, [campo]: exibir };
        this.persist();
    }

    get numeracaoEstantes(): boolean {
        const { nome, id, quantidade } = this.camposEstante;
        return !nome && !id && !quantidade;
    }

    /** Numeração visual por grupo, em ordem de linha e coluna, sem contar corredores. */
    numeroVisual(grupo: Grupo, slot: Posicao): number {
        return grupo.slots.filter(s => !s.blocked &&
            (s.r < slot.r || (s.r === slot.r && s.c <= slot.c))).length;
    }

    get activeGroup(): Grupo {
        return this.groups.find(g => g.key === this.state.activeKey) ?? this.groups[0];
    }

    private load(): Estado | null {
        try {
            const raw = localStorage.getItem(this.storageKey);
            if (!raw) return null;
            const data = JSON.parse(raw) as Estado;
            if (!Array.isArray(data.groups) || !data.groups.length ||
                !Number.isInteger(data.nextId) || !this.validCount(data.defaultShelfCount) ||
                !data.groups.every(g => Array.isArray(g.slots) && Array.isArray(g.archived) &&
                    g.slots.length === g.rows * g.cols)) return null;
            return data;
        } catch { return null; }
    }

    /** Remove somente os registros fictícios da versão anterior, sem apagar a planta salva. */
    private removeDemoData(): void {
        const demoCodes = new Set(['MAT-001', 'MAT-015', 'MAT-021', 'MAT-032', 'MAT-044', 'MAT-053']);
        let changed = false;

        for (const group of this.groups) {
            for (const slot of [...group.slots, ...group.archived]) {
                const contents = slot.contents.filter(p => !demoCodes.has(p.itemCode));
                if (contents.length !== slot.contents.length) {
                    slot.contents = contents;
                    changed = true;
                }

                // A única marca de conferência simulada era a posição 01-05 do grupo central.
                if (group.key === 'central' && slot.idlocalizacao === 5 &&
                    slot.r === 1 && slot.c === 5 && slot.review && !slot.contents.length) {
                    slot.review = false;
                    changed = true;
                }
            }
        }

        if (changed) this.persist();
    }

    /** Projeção do estoque do catálogo para o mapa. Não soma novamente as entradas.
     * Localizações antigas sem vínculo explícito não são atribuídas a estantes por suposição.
     */
    refreshStock(): void {
        if (this.modoApi) return; // As rotas consultam o banco antes de abrir a tela.
        this.banco!.ler(d => ({ itens: d.itens, categorias: d.categorias, locais: d.localizacoes })).subscribe({
            next: d => {
                this.materials.splice(0, this.materials.length, ...d.itens.map(item => ({
                    code: 'ITEM-' + item.idItem,
                    name: item.descricaoItem,
                    category: d.categorias.find(c => c.idCategoria === item.idCategoria)?.tipo ?? '',
                    unit: item.unidade,
                    stock: (item.estoques ?? []).reduce((n, e) => n + e.saldo, 0),
                    min: item.iMinimo ?? 0, ativo: item.statusIt === 'A'
                })));
                for (const group of this.groups) {
                    for (const slot of [...group.slots, ...group.archived]) {
                        // A projeção é reconstruída; a planta continua sendo a fonte da geometria.
                        slot.contents = slot.contents.filter(p => !/^ITEM-\d+$/.test(p.itemCode));
                    }
                }
                for (const item of d.itens) {
                    for (const stock of item.estoques ?? []) {
                        if (stock.saldo <= 0 && !(stock.eMinimo > 0) && !((item.iMinimo ?? 0) > 0)) continue;
                        const local = d.locais.find(l => l.idLocalizacao === stock.idLocalizacao);
                        if (!local || local.idEstante == null || !local.grupoKey ||
                            !local.prateleira || !local.posicaoInterna) continue;
                        const group = this.groups.find(g => g.key === local.grupoKey);
                        const slot = group && [...group.slots, ...group.archived].find(s => s.idlocalizacao === local.idEstante);
                        if (slot) slot.contents.push({
                            level: local.prateleira, position: local.posicaoInterna,
                            itemCode: 'ITEM-' + item.idItem, qty: stock.saldo, minimoLocal: stock.eMinimo, idLocalizacao: stock.idLocalizacao
                        });
                    }
                }
            }
        });
    }

    /** Garante que a geometria de destino existe no armazenamento antes de registrar estoque. */
    ensureSaved(): void {
        this.persist();
        if (this.avisoPersistencia) throw new Error(this.avisoPersistencia);
    }

    private persist(): void {
        if (this.modoApi) return; // Geometria real é persistida explicitamente pela API.
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.state));
            this.avisoPersistencia = '';
        } catch {
            this.avisoPersistencia = 'Não foi possível gravar no navegador. As alterações valem apenas nesta sessão.';
        }
    }

    private newSlot(r: number, c: number, id: number): Posicao {
        return { idlocalizacao: id, r, c, blocked: false, review: false, descricao: '', contents: [] };
    }

    private createInitial(): Estado {
        let nextId = 1;
        const groups = [
            ['central', 'Depósito Principal']
        ].map(([key, name]): Grupo => ({
            key, name, numero: 1, rows: 8, cols: 8, archived: [],
            slots: Array.from({ length: 64 }, (_, i) =>
                this.newSlot(Math.floor(i / 8) + 1, i % 8 + 1, nextId++))
        }));

        return { groups, nextId, defaultShelfCount: 5, defaultPositionCount: 5, nextGroupNumber: 2, activeKey: 'central' };
    }

    selectGroup(key: string): void {
        if (this.groups.some(g => g.key === key)) {
            this.state.activeKey = key;
            this.persist();
        }
    }

    material(code: string): Material | undefined {
        return this.materials.find(m => m.code === code);
    }

    shelfCount(slot: Posicao): number {
        return slot.shelfCount ?? this.defaultShelfCount;
    }

    estanteEmInventario(slot: Posicao): boolean {
        return !slot.blocked && (this.modoApi
            ? this.estantesAuditadas.has(slot.idlocalizacao)
            : this.banco!.estanteEmInventario(slot.idlocalizacao));
    }

    localEmInventario(idLocalizacao: number | undefined, slot: Posicao): boolean {
        if (this.modoApi && idLocalizacao != null) return this.idsInventario.has(idLocalizacao);
        return this.estanteEmInventario(slot);
    }

    situacaoConteudo(p: Conteudo, slot: Posicao, item = this.material(p.itemCode)): Situacao {
        if (this.localEmInventario(p.idLocalizacao, slot)) return 'review';
        if (item?.ativo !== false) {
            if (item && item.min > 0 && item.stock < item.min) return 'critical';
            const minimoLocal = p.minimoLocal ?? 0;
            if (minimoLocal > 0 && p.qty < minimoLocal) return 'low';
        }
        return p.qty > 0 ? 'good' : 'empty';
    }

    situacao(slot: Posicao): Situacao {
        if (this.estanteEmInventario(slot)) return 'review';
        let resultado: Situacao = 'empty';
        for (const p of slot.contents) {
            const situacao = this.situacaoConteudo(p, slot);
            if (situacao === 'critical') return 'critical';
            if (situacao === 'low' || (situacao === 'good' && resultado === 'empty')) resultado = situacao;
        }
        return resultado;
    }

    normalize(value: string): string {
        return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    }

    matches(item: Material, query: string, mode: Busca): boolean {
        const q = this.normalize(query);
        if (!q) return true;
        const id = String(Number(item.code.split('-').pop()));
        const values = mode === 'name' ? [item.name] : mode === 'id' ? [item.code, id] :
            mode === 'category' ? [item.category] : [item.name, item.code, id, item.category];
        return values.some(v => this.normalize(v).includes(q));
    }

    matchingRack(slot: Posicao, query: string, mode: Busca): boolean {
        return !slot.blocked && !!this.normalize(query) &&
            slot.contents.some(p => {
                const item = this.material(p.itemCode);
                return !!item && this.matches(item, query, mode);
            });
    }

    private validCount(n: number): boolean { return Number.isInteger(n) && n >= 1 && n <= 30; }
    private minimum(slot: Posicao): number {
        return Math.max(1, ...slot.contents.map(p => p.level));
    }

    setShelfCount(slot: Posicao, n: number | null): string {
        const bloqueio = this.bloqueioInventario();
        if (bloqueio) return bloqueio;
        const count = n ?? this.defaultShelfCount;
        if (!this.validCount(count)) return 'Informe de 1 a 30 prateleiras.';
        if (count < this.minimum(slot)) return 'Não é possível remover prateleiras com materiais vinculados.';
        if (n === null) delete slot.shelfCount;
        else slot.shelfCount = n;
        this.persist();
        return '';
    }

    setDefault(n: number, all: boolean, posicoes = this.defaultPositionCount): string {
        const bloqueio = this.bloqueioInventario();
        if (bloqueio) return bloqueio;
        if (!this.validCount(n)) return 'Informe de 1 a 30 prateleiras.';
        const affected = this.groups.flatMap(g => [...g.slots, ...g.archived]).filter(s => all || s.shelfCount == null);
        if (affected.some(s => this.minimum(s) > n)) return 'Há materiais acima desse limite. Realocação necessária.';
        if (!Number.isSafeInteger(posicoes) || posicoes < 1 || posicoes > 1295)
            return 'Informe de 1 a 1295 posições por andar.';
        if (this.modoApi && this.groups.some(g => [...g.slots, ...g.archived]
            .some(s => s.contents.some(c => c.position > posicoes))))
            return 'Há materiais em posições acima desse limite. Realocação necessária.';
        this.state.defaultShelfCount = n;
        this.state.defaultPositionCount = posicoes;
        if (all) affected.forEach(s => delete s.shelfCount);
        this.persist();
        return '';
    }

    /** Alterações são validadas antes de trocar a planta ou consumir novos IDs. */
    saveGroup(key: string, name: string, rows: number, cols: number, disabled: Set<string>, descriptions: ReadonlyMap<string, string> = new Map()): string {
        const bloqueio = this.bloqueioInventario();
        if (bloqueio) return bloqueio;
        const group = this.groups.find(g => g.key === key);
        name = name.trim();
        if (!group || !name || name.length > 45 || !Number.isInteger(rows) || !Number.isInteger(cols) ||
            rows < 1 || rows > 15 || cols < 1 || cols > 16) return 'Informe nome, 1–15 linhas e 1–16 colunas.';
        if (this.groups.some(g => g.key !== key && this.normalize(g.name) === this.normalize(name))) {
            return 'Já existe um grupo com esse nome.';
        }
        if ([...descriptions.values()].some(value => value.trim().length > 60)) {
            return 'A descrição da estante deve ter até 60 caracteres.';
        }
        const existing = [...group.slots, ...group.archived];
        if (existing.some(s => s.contents.length && (s.r > rows || s.c > cols || disabled.has(this.coord(s.r, s.c))))) {
            return 'Não é possível remover ou bloquear posições com material vinculado.';
        }
        const coordinates = Array.from({ length: rows * cols }, (_, i) => ({ r: Math.floor(i / cols) + 1, c: i % cols + 1 }));
        const byCoord = new Map(existing.map(s => [this.coord(s.r, s.c), s]));
        group.slots = coordinates.map(({ r, c }) => {
            const old = byCoord.get(this.coord(r, c));
            const slot = old ?? this.newSlot(r, c, this.state.nextId++);
            const key = this.coord(r, c);
            return { ...slot, blocked: disabled.has(key), descricao: (descriptions.get(key) ?? slot.descricao ?? '').trim() };
        });
        group.archived = existing.filter(s => s.r > rows || s.c > cols).map(slot => ({
            ...slot, descricao: (descriptions.get(this.coord(slot.r, slot.c)) ?? slot.descricao ?? '').trim()
        }));
        group.name = name;
        group.rows = rows;
        group.cols = cols;
        this.state.activeKey = key;
        this.persist();
        return '';
    }

    coord(r: number, c: number): string { return r + ':' + c; }

    createGroup(name: string): Grupo | null {
        if (this.bloqueioInventario()) return null;
        name = name.trim();
        if (this.groups.length >= 12 || !name || name.length > 45 ||
            this.groups.some(g => this.normalize(g.name) === this.normalize(name))) return null;
        const numero = this.state.nextGroupNumber ?? Math.max(0, ...this.groups.map((g,i) => g.numero ?? i + 1)) + 1;
        this.state.nextGroupNumber = numero + 1;
        const group: Grupo = {
            key: 'grupo-' + this.state.nextId, numero, name,
            rows: 8, cols: 8, archived: [],
            slots: Array.from({ length: 64 }, (_, i) => this.newSlot(Math.floor(i / 8) + 1, i % 8 + 1, this.state.nextId++))
        };
        this.groups.push(group);
        this.selectGroup(group.key);
        return group;
    }

    /** Um grupo ocupado ou o último grupo não pode ser removido.
     * O contador de IDs permanece intacto para não reutilizar localizações excluídas.
     */
    groupRemovalError(key: string): string {
        const bloqueio = this.bloqueioInventario();
        if (bloqueio) return bloqueio;
        const group = this.groups.find(g => g.key === key);
        if (!group) return 'Grupo não encontrado.';
        if ([...group.slots, ...group.archived].some(s => s.contents.length > 0)) {
            return 'Este grupo possui materiais vinculados. Realocação necessária antes de excluir.';
        }
        if (this.groups.length <= 1) return 'Mantenha pelo menos um grupo para o painel.';
        return '';
    }

    deleteGroup(key: string): string {
        const error = this.groupRemovalError(key);
        if (error) return error;
        const index = this.groups.findIndex(g => g.key === key);
        this.groups.splice(index, 1);
        if (this.state.activeKey === key) {
            this.state.activeKey = this.groups[Math.min(index, this.groups.length - 1)].key;
        }
        this.persist();
        return '';
    }

    setTheme(dark: boolean): void {
        document.body.classList.toggle('dark', dark);
        try { localStorage.setItem('pqn-angular-tema', dark ? 'dark' : 'light'); } catch { }
    }
}
