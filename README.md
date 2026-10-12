# WiresharkEasy

Mostra, em linguagem simples, quais programas do seu PC estão usando a internet
e com quem eles estão conversando. Só para Windows.

Diferente do Wireshark, não captura pacotes: lê a tabela de conexões do Windows
(via `psutil`), então **não instala driver nenhum** e não precisa de administrador.
Os dados nunca saem do PC: o coletor só escuta em `127.0.0.1`.

## Estrutura

- `backend/` – coletor em Python (FastAPI + psutil), porta 8765
  - `collector.py` lê as conexões e agrupa por programa
  - `friendly.py` traduz executáveis, nomes de servidores e portas para português
  - `resolver.py` descobre o nome do servidor (DNS reverso) em segundo plano
  - `ipdb.py` base local IP → empresa dona da rede e país de registro
- `frontend/` – interface em React (Vite)

## Rodando

```bash
# backend (uma vez)
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt

# frontend (uma vez)
cd frontend
npm install
npm run build
```

Baixe a base de empresas e países (~9 MB, [iptoasn.com](https://iptoasn.com),
domínio público). Ela fica em `backend/data/`, fora do git; rode de novo de vez
em quando para atualizar:

```bash
cd backend
.venv\Scripts\python -m wiresharkeasy.ipdb
```

Sem ela o app funciona, mas muitos servidores aparecem como "não identificados".

Depois, só o coletor (ele também serve a interface já compilada):

```bash
cd backend
.venv\Scripts\python -m wiresharkeasy
```

Abra http://127.0.0.1:8765.

Para desenvolver a interface com recarga automática, deixe o coletor rodando e
use `npm run dev` em `frontend/` (http://localhost:5180, com proxy para `/api`).

## Testes

```bash
cd backend && .venv\Scripts\python -m pytest
cd frontend && npm test
```

## Roadmap

1. ✅ Programa → com quem está conectado (psutil + DNS reverso)
2. ✅ Empresa e país de qualquer IP (base local IP→ASN), mesmo sem DNS reverso.
   O país é o de **registro da rede**, não a localização física do servidor
   (um servidor do Google em São Paulo aparece como "Estados Unidos").
3. Volume de dados por programa e nome real dos sites (Npcap: DNS/SNI)
4. Classificação e alertas ("rastreador", "desconhecido enviando muito")
5. Histórico
