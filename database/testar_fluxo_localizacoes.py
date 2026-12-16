"""Smoke test HTTP. Rode apenas em banco descartável, recém-criado e sem planta.

Fixtures mínimas: categoria, setor, funcionário e fornecedor ativos com ID 1.
python database/testar_fluxo_localizacoes.py http://127.0.0.1:13380
"""
import sys

from cliente_teste import administrador_teste

cliente = administrador_teste(sys.argv[1])

def call(path, method="GET", body=None, code=None):
    return cliente.call(path, method, body, code)

assert call('Planta')['planta'] is None
assert call('diagnostico/esquema')['verificacaoBasicaOk']
assert call('Localizacao') == []
def rack(i, c=1):
    return dict(idlocalizacao=i, r=1, c=c, blocked=False)
state = dict(groups=[
    dict(key='central', numero=1, name='Principal', rows=1, cols=2, slots=[rack(1), rack(2, 2)], archived=[]),
    dict(key='grupo-3', numero=2, name='Reserva', rows=1, cols=1, slots=[rack(3)], archived=[])],
    nextId=4, nextGroupNumber=3, defaultShelfCount=6, defaultPositionCount=5, activeKey='central')
rev = call('Planta', 'PUT', dict(revisao=0, planta=state))['revisao']
rows = call('Localizacao')
assert all(not ({'grupoNumero', 'andarNumero', 'posicaoNumero'} & r.keys()) for r in rows)
index = {(int(r['sala']), r['idEstante'], int(r['andar']), int(r['posicao'])): r['idLocalizacao'] for r in rows}
assert len(index) == len(rows) == 90
assert set(index) == {(g, s, a, p) for g,s in [(1,1),(1,2),(2,3)] for a in range(1,7) for p in range(1,6)}
assert len(set(index.values())) == 90 and min(index.values()) > 0
where = index[2,3,6,5]
assert call('Planta/posicao','POST',dict(grupoKey='grupo-3',idEstante=3,prateleira=6,posicao=5))['idLocalizacao'] == where
call('Planta/posicao','POST',dict(grupoKey='grupo-3',idEstante=3,prateleira=6,posicao=6),code=409)
assert len(call('Localizacao')) == 90
rev = call('Planta', 'PUT', dict(revisao=rev, planta=state))['revisao']
assert {r['idLocalizacao'] for r in call('Localizacao')} == set(index.values())
item = call('Item','POST',dict(idItem=0,idCategoria=1,descricaoItem='Item de teste',unidade='UN',statusIt='A',estoques=[]))['idItem']
assert call(f'Item/{item}')['estoque'] == []
entry = dict(idItem=item,idFuncionario=1,idFornecedor=1,idLocalizacao=where,quantidade=10,
             dataHoraE='2026-12-03T11:00:00',lote='TESTE',tipoE='recebimento',eMinimo=2,eMaximo=20)
call('Movimentacoes/entradas','POST',entry)
sale = dict(idFuncionario=1,idAlmoxarife=1,dataHoraS='2026-12-03T12:00:00',justificativa='Teste',
            tipoS='consumo',itens=[dict(idItem=item,idLocalizacao=where,quantidadeS=3)])
call('Movimentacoes/saidas','POST',sale)
e = call(f'Item/{item}')['estoque'][0]
assert (e['saldo'], e['idLocalizacao']) == (7,where)
assert tuple(e['localizacao'][k] for k in ('sala','idEstante','andar','posicao')) == ('2',3,'6','5')
assert call('Movimentacoes/entradas')[0]['localizacao']['idLocalizacao'] == where
assert call('Movimentacoes/saidas')[0]['itens'][0]['localizacao']['idLocalizacao'] == where
state['defaultPositionCount'] = 4
call('Planta','PUT',dict(revisao=rev,planta=state),code=409)
assert call(f'Item/{item}')['estoque'][0]['saldo'] == 7
print('OK: planta vazia, 90 endereços, dois grupos, IDs estáveis, item no catálogo, entrada 10, saída 3, saldo 7 e proteção de histórico.')
