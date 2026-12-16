"""Valida sessão, perfis e revogação em uma API local com banco descartável."""
import argparse
import secrets
from cliente_teste import ClienteTeste, administrador_teste

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("url")
parser.add_argument("--base-descartavel", action="store_true", required=True)
args = parser.parse_args()
origem = args.url
admin = administrador_teste(origem)
anonimo = ClienteTeste(origem)
assert anonimo.call("Auth/sessao")["conta"] is None
anonimo.call("Item", code=401)
anonimo.call("Funcionario", code=401)
anonimo.call("Auth/entrar", "POST", {"usuario": "inexistente", "senha": "invalida"}, 400, csrf=False)
anonimo.call("Auth/entrar", "POST", {"usuario": "inexistente", "senha": "invalida"}, 401)
admin.call("Setor", "POST", {"nomeSetor": "Token inválido"}, 400, csrf=False)
assert admin.call("diagnostico/esquema")["verificacaoBasicaOk"]

setor = admin.call("Setor", "POST", {"nomeSetor": "Acesso " + secrets.token_hex(4)}, 201)["idSetor"]
categoria = admin.call("Categorium", "POST", {"tipo": "Acesso " + secrets.token_hex(4)}, 201)["idCategoria"]
senha = secrets.token_urlsafe(20)
contas = {}
for perfil in ("consulta", "operador"):
    pessoa = {"usuario": perfil + secrets.token_hex(4), "senha": senha, "idSetor": setor,
              "nomeFu": "Usuário " + perfil, "statusFu": "A", "cargo": "Teste", "perfil": perfil}
    novo = admin.call("Funcionario", "POST", pessoa, 201)
    assert "senha" not in novo and novo["perfil"] == perfil
    cliente = ClienteTeste(origem)
    assert cliente.entrar(pessoa["usuario"].upper(), senha)["perfil"] == perfil
    assert all(f["usuario"] is None for f in cliente.call("Funcionario"))
    contas[perfil] = (cliente, novo["idFuncionario"], pessoa)

consulta, _, _ = contas["consulta"]
operador, id_operador, pessoa_operador = contas["operador"]
item = {"idCategoria": categoria, "descricaoItem": "Registro de teste de acesso", "unidade": "UN", "statusIt": "A"}
assert consulta.call("Item") is not None
consulta.call("Item", "POST", item, 403)
operador.call("Setor", "POST", {"nomeSetor": "Sem autorização"}, 403)
operador.call("Planta", "PUT", {}, 403)
operador.call("Funcionario", "POST", pessoa_operador, 403)
novo_item = operador.call("Item", "POST", item, 201)["idItem"]
operador.call("Item/" + str(novo_item), "DELETE", code=403)
admin.call("Item/" + str(novo_item), "DELETE", code=204)

pessoa_operador["perfil"] = "consulta"
pessoa_operador["senha"] = ""
admin.call(f"Funcionario/{id_operador}/{setor}", "PUT", pessoa_operador)
operador.call("Item", code=401)
assert operador.entrar(pessoa_operador["usuario"], senha)["perfil"] == "consulta"
operador.call("Auth/sair", "POST", {}, 204)
operador.call("Item", code=401)
assert operador.call("Auth/sessao")["conta"] is None

meu = admin.call("Auth/sessao")["conta"]
f = admin.call("Funcionario/" + str(meu["idFuncionario"]))
admin.call(f"Funcionario/{f['idFuncionario']}/{f['idSetor']}", "PUT",
           {**f, "perfil": "consulta", "senha": ""}, 409)
print("OK: login, antifalsificação, perfis, sessão revogada e proteção do último administrador.")
