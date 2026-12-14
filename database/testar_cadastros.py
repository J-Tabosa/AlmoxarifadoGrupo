"""Teste HTTP dos cadastros e vínculos. Execute somente em banco local descartável."""
import argparse
import json
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, ProxyHandler
from uuid import uuid4

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("url")
parser.add_argument("--base-descartavel", action="store_true", required=True)
args = parser.parse_args()
url = urlsplit(args.url)
if url.scheme not in ("http", "https") or url.hostname not in ("localhost", "127.0.0.1", "::1") or url.path not in ("", "/") or url.query or url.fragment or url.username:
    parser.error("Informe a URL local da API sem caminhos ou credenciais.")
base = args.url.rstrip("/") + "/api/"
opener = build_opener(ProxyHandler({}))

def call(path, method="GET", body=None, code=200):
    request = Request(base + path, None if body is None else json.dumps(body).encode(),
                      {"Content-Type": "application/json"}, method=method)
    try:
        with opener.open(request, timeout=30) as response:
            status, raw = response.status, response.read()
    except HTTPError as e:
        status, raw = e.code, e.read()
    assert status == code, (method, path, status, raw[:500])
    if raw and raw[:1] in (b"{", b"["):
        return json.loads(raw)
    return raw.decode() if raw else None

assert call("diagnostico/esquema")["verificacaoBasicaOk"]
sufixo = uuid4().hex[:8]
setor_nome = "Setor teste " + sufixo
categoria_nome = "Categoria teste " + sufixo
setor = call("Setor", "POST", {"nomeSetor": setor_nome}, 201)["idSetor"]
call("Setor", "POST", {"nomeSetor": setor_nome}, 409)
call(f"Setor/{setor}", "PUT", {"nomeSetor": setor_nome + " editado"}, 204)
assert call(f"Setor/{setor}")["nomeSetor"].endswith("editado")
f = {"idSetor": setor, "nomeFu": "Funcionario teste", "cargo": "Analista", "statusFu": "A", "senha": "SenhaTeste123"}
funcionario = call("Funcionario", "POST", f, 201)["idFuncionario"]
assert all("senha" not in k.lower() for r in call("Funcionario") for k in r)
call(f"Setor/{setor}", "DELETE", code=409)
f["statusFu"] = "I"
f["senha"] = ""
call(f"Funcionario/{funcionario}/{setor}", "PUT", f)
assert call(f"Funcionario/{funcionario}")["statusFu"] == "I"
call(f"Funcionario/{funcionario}/{setor}", "DELETE", code=204)
call(f"Setor/{setor}", "DELETE", code=204)

categoria = call("Categorium", "POST", {"tipo": categoria_nome, "idCategoria": 0}, 201)["idCategoria"]
call("Categorium", "POST", {"tipo": categoria_nome, "idCategoria": 0}, 409)
call(f"Categorium/{categoria}", "PUT", {"tipo": categoria_nome + " editada", "idCategoria": categoria}, 204)
usadas = {u["codigo"] for u in call("Unidade")}
codigo = next(c + n for c in "ZYXWVQ" for n in "0123456789" if c + n not in usadas)
unidade = {"codigo": codigo, "descricao": "Medida de teste"}
call("Unidade", "POST", unidade, 201)
call("Unidade", "POST", unidade, 409)
unidade["descricao"] = "Medida editada"
call(f"Unidade/{codigo}", "PUT", unidade)
assert call(f"Unidade/{codigo}")["descricao"] == "Medida editada"
payload = {"idItem": 0, "idCategoria": categoria, "descricaoItem": "Material teste " + sufixo,
           "unidade": codigo, "statusIt": "A", "iMinimo": 0, "iMaximo": 0, "estoques": []}
item = call("Item", "POST", payload, 201)["idItem"]
assert call(f"Item/{item}")["unidade"] == codigo
call(f"Unidade/{codigo}", "DELETE", code=409)
call(f"Categorium/{categoria}", "DELETE", code=409)
call(f"Item/{item}", "DELETE", code=204)
call(f"Unidade/{codigo}", "DELETE", code=204)
call(f"Categorium/{categoria}", "DELETE", code=204)
assert not any(u["codigo"] == codigo for u in call("Unidade"))
print("OK: CRUDs de funcionários, setores, categorias e unidades; integração item/catálogo; proteção de vínculos e senhas.")
