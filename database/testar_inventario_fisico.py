"""Teste HTTP com banco DESCARTÁVEL, recém-criado pelo script 00 (ou migrado até 07).

Prepare categoria, setor, funcionário ativo e fornecedor ativo, todos com ID 1.
A planta deve estar vazia. O teste cria estoque e registra movimentos reais nesse banco.
Uso: python3 database/testar_inventario_fisico.py http://127.0.0.1:5182 --base-descartavel
"""
import argparse
import json
from datetime import date, timedelta
from urllib.parse import urlsplit
from urllib.error import HTTPError
from urllib.request import Request, build_opener, ProxyHandler
from uuid import uuid4

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("url", help="URL da API local, sem /api")
parser.add_argument("--base-descartavel", action="store_true", required=True, help="confirma que a base pode receber dados fictícios")
args = parser.parse_args()
url = urlsplit(args.url)
if url.scheme not in ("http", "https") or url.hostname not in ("localhost", "127.0.0.1", "::1") or url.path not in ("", "/") or url.query or url.fragment or url.username:
    parser.error("Informe a URL local da API sem caminhos ou credenciais.")
base = args.url.rstrip("/") + "/api/"
opener = build_opener(ProxyHandler({}))


def call(path, method="GET", body=None, code=200):
    data = None if body is None else json.dumps(body).encode()
    request = Request(base + path, data, {"Content-Type": "application/json"}, method=method)
    try:
        with opener.open(request, timeout=30) as response:
            status, raw = response.status, response.read()
    except HTTPError as err:
        status, raw = err.code, err.read()
    assert status == code, (method, path, status, raw[:1000])
    if raw and raw[:1] in (b"{", b"["):
        return json.loads(raw)
    return raw.decode() if raw else None


assert call("Planta")["planta"] is None, "Use uma base descartável e sem planta"
layout = dict(groups=[dict(key="central", numero=1, name="Principal", rows=1, cols=3,
                           slots=[dict(idlocalizacao=i, r=1, c=i, blocked=False) for i in range(1, 4)],
                           archived=[])],
              nextId=4, nextGroupNumber=2, defaultShelfCount=2, defaultPositionCount=2, activeKey="central")
call("Planta", "PUT", dict(revisao=0, planta=layout))
locais = {(r["idEstante"], r["andar"], r["posicao"]): r["idLocalizacao"] for r in call("Localizacao")}
assert len(locais) == 12
auditoradas = {v for (estante, _, _), v in locais.items() if estante in (1, 2)}
pos1, pos2, livre = locais[1, "1", "1"], locais[2, "2", "1"], locais[3, "1", "1"]
vazia = locais[1, "1", "2"]

item = call("Item", "POST", dict(idItem=0, idCategoria=1, descricaoItem="Peça inventariada",
                                unidade="UN", statusIt="A", iMinimo=20, iMaximo=90, estoques=[]), 201)["idItem"]
ficha = call(f"Item/{item}")
assert (ficha["iMinimo"], ficha["iMaximo"]) == (20, 90)


dia = date.today()


def entrada(local, qtd, code=200):
    return call("Movimentacoes/entradas", "POST", dict(
        idItem=item, idFuncionario=1, idFornecedor=1, idLocalizacao=local, quantidade=qtd,
        dataHoraE=f"{dia}T11:00:00", lote="TESTE", validade=str(dia + timedelta(days=30)), tipoE="recebimento", eMinimo=2, eMaximo=20), code)


def saida(local, qtd, method="POST", req=None, code=200):
    path = "Movimentacoes/saidas" + (f"/{req}" if req else "")
    return call(path, method, dict(idFuncionario=1, idAlmoxarife=1, dataHoraS=f"{dia}T12:00:00",
                                   justificativa="Teste", tipoS="consumo",
                                   itens=[dict(idItem=item, idLocalizacao=local, quantidadeS=qtd)]), code)


entrada(pos1, 10)
entrada(pos2, 5)
entrada(livre, 7)
req = saida(pos1, 1)["idRequisicao"]

inicio = dict(idFuncionario=1, estantes=[dict(sala="1", idEstante=i) for i in (1, 2)])
a = call("Inventario", "POST", inicio, 201)
id_a = a["idInventario"]
assert a["status"] == "A" and a["dataFim"] is None
assert {r["idLocalizacao"] for r in a["locais"]} == auditoradas
assert {r["idLocalizacao"]: (r["saldoSistema"], r["saldoTotal"]) for r in a["contagens"]} == {pos1: (9, 21), pos2: (5, 21)}
assert set(call("Inventario/bloqueios")) == auditoradas == set(call("Planta")["inventarios"])
assert any(x["idInventario"] == id_a and len(x["locais"]) == 8 for x in call("Inventario"))
call("Inventario", "POST", inicio, 409)
entrada(vazia, 1, 409)
entrada(pos1, 1, 409)
saida(pos1, 1, code=409)
saida(livre, 1, method="PUT", req=req, code=409)  # novo destino é livre, mas estornaria origem travada
call(f"Movimentacoes/saidas/{req}", "DELETE", code=409)
entrada(livre, 4)
saida(livre, 2)
paralelo = call("Inventario", "POST", dict(idFuncionario=1, estantes=[dict(sala="1", idEstante=3)]), 201)
call(f'Inventario/{paralelo["idInventario"]}/cancelar', "POST", code=204)
assert set(call("Inventario/bloqueios")) == auditoradas


def salvar(rows, concluir=False, code=200):
    return call(f"Inventario/{id_a}/ocorrencias", "POST", dict(contagens=rows, concluir=concluir), code)


def linha(local, qtd, obs):
    return dict(idItem=item, idLocalizacao=local, saldoFisico=qtd, observacao=obs)


primeira = linha(pos1, 6, "Falta")
segunda = linha(pos2, 7, "Sobra")
salvar([primeira])
rascunho = call(f"Inventario/{id_a}")
assert rascunho["status"] == "A"
assert any(c["idLocalizacao"] == pos1 and c["saldoFisico"] == 6 and c["observacao"] == "Falta" for c in rascunho["contagens"])
salvar([], True, 400)
salvar([linha(livre, 5, "Fora do escopo")], code=400)
pendente = salvar([segunda], True)
assert pendente["status"] == "P" and pendente["dataFim"] is None
assert len(pendente["divergencias"]) == 2
assert set(call("Inventario/bloqueios")) == auditoradas
call(f"Inventario/{id_a}/cancelar", "POST", code=409)
entrada(vazia, 1, 409)
alertas = call("Alertas/sincronizar", "POST", {})
divergencias = {a["idLocalizacao"]: a for a in alertas if a["idInventario"] == id_a}
falta, sobra = divergencias[pos1], divergencias[pos2]
assert falta["diferenca"] == -3 and sobra["diferenca"] == 2


def ajustar(alerta, qtd, tipo, chave=None, code=200):
    return call(f'Alertas/{alerta["id"]}/contramedidas', "POST", dict(
        descricao="Ajuste de teste", responsavel="Contador", tipo=tipo,
        quantidade=qtd, chaveOperacao=chave or str(uuid4())), code)


ajustar(falta, 1, "entrada", code=400)
ajustar(falta, 4, "saida", code=400)
chave = str(uuid4())
def recibo(alerta, resposta):
    return next(a for a in resposta if a["id"] == alerta["id"])


parcial = recibo(falta, ajustar(falta, 1, "saida", chave))
assert parcial["estado"] == "aberto" and parcial["quantidadePendente"] == 2 and parcial["estanteBloqueada"]
assert len(parcial["contramedidas"]) == 1 and parcial["contramedidas"][0]["quantidade"] == 1
refeito = recibo(falta, ajustar(falta, 1, "saida", chave))  # mesma operação não reaplica
assert refeito["contramedidas"][0]["id"] == parcial["contramedidas"][0]["id"]
ajustar(falta, 2, "saida", chave, code=409)  # não reaproveitar a chave com outra quantidade
assert set(call("Inventario/bloqueios")) == auditoradas
resolvido = recibo(falta, ajustar(falta, 2, "saida"))
assert resolvido["estado"] == "resolvido" and resolvido["estanteBloqueada"]
assert set(call("Inventario/bloqueios")) == auditoradas
chave_final = str(uuid4())
liberado = recibo(sobra, ajustar(sobra, 2, "entrada", chave_final))
assert liberado["estado"] == "resolvido" and not liberado["estanteBloqueada"]
assert recibo(sobra, ajustar(sobra, 2, "entrada", chave_final))["contramedidas"][0]["id"] == liberado["contramedidas"][0]["id"]
assert call("Inventario/bloqueios") == []

# Reabrir a Central após o último ajuste não pode perder os registros nem
# recriar ocorrências que a contagem já publicou.
salvos = call("Alertas")
recarregados = call("Alertas/sincronizar", "POST", {})
for lista in (salvos, recarregados):
    encerrados = [a for a in lista if a.get("idInventario") == id_a]
    assert {a["id"] for a in encerrados} == {falta["id"], sobra["id"]} and len(encerrados) == 2
    assert all(a["estado"] == "resolvido" and not a["estanteBloqueada"] for a in encerrados)
    assert sum(len(a["contramedidas"]) for a in encerrados) == 3

final = call(f"Inventario/{id_a}")
assert final["status"] == "F" and final["dataFim"]
saldos = {r["idLocalizacao"]: r["saldo"] for r in call(f"Item/{item}")["estoque"]}
assert saldos == {pos1: 6, pos2: 7, livre: 9}
movs = [m for m in call("Alertas/movimentos-inventario") if m["idInventario"] == id_a]
assert len(movs) == 3 and sum(m["quantidade"] for m in movs if m["tipo"] == "saida") == 3
entrada(vazia, 1)  # primeira movimentação após a liberação
print("OK: duas estantes e posições vazias travadas, estornos barrados, movimento fora do escopo, rascunho persistido, ajustes parciais e idempotentes, liberação e histórico.")

# O F9 deve refletir os acertos no saldo, preservando os fluxos operacionais.
rel = call(f"Relatorios?inicio={dia}&fim={dia}")
assert sum(e["saldo"] for e in rel["estoques"] if e["item"] == item) == 23
assert [(e["quantidade"], e["linhas"]) for e in rel["entradas"] if e["item"] == item] == [(27, 5)]
assert [(s["quantidade"], s["linhas"]) for s in rel["saidas"] if s["item"] == item] == [(3, 2)]
assert len([l for l in rel["lotes"] if l["item"] == item]) == 4  # lote repetido no mesmo local
assert {i["id"] for i in rel["inventarios"]} == {id_a}  # cancelado excluído
assert sorted(d["fisico"] - d["sistema"] for d in rel["inventarios"][0]["divergencias"]) == [-3, 2]
assert "senha" not in json.dumps(rel).lower()
call(f"Relatorios?inicio={dia - timedelta(days=366)}&fim={dia}", code=400)
call(f"Relatorios?inicio={dia}&fim={dia - timedelta(days=1)}", code=400)
print("OK: relatórios reconciliados com entradas, saídas, lotes, estoque e inventário.")
