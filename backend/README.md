# Como funciona o coletor

O coletor é o programa em Python que fica rodando escondido no Windows. Ele
observa a rede do PC, transforma o que vê em informações que um leigo entende
("o Chrome baixou 300 MB da Google"), avisa quando algo parece estranho e guarda
o histórico. A interface (a página em `http://127.0.0.1:8765`) só **mostra** o
que o coletor já preparou.

Este documento explica o funcionamento em alto nível. Para instalar e rodar,
veja o [README principal](../README.md).

## Visão geral

```mermaid
flowchart LR
    subgraph Windows
        T[Tabela de conexões<br/>do Windows]
        N[Placas de rede<br/>via Npcap]
    end

    subgraph Coletor
        C[collector<br/>quem conversa com quem]
        S[sniffer<br/>bytes e nomes de sites]
        U[usage<br/>soma por programa]
        I[ipdb + resolver<br/>de quem é cada IP]
        A[alerts<br/>regras de comportamento]
        H[(history<br/>SQLite)]
        W[notifier<br/>avisos do Windows]
        API[API local<br/>127.0.0.1:8765]
    end

    T --> C
    N --> S --> U
    C --> U
    I --> C
    U --> A --> W
    A --> H
    U --> H
    C --> API
    U --> API
    A --> API
    H --> API
    API --> UI[Interface no navegador]
```

O coletor junta **duas fontes** que se completam:

| Fonte | O que responde | Precisa de |
|---|---|---|
| **Tabela de conexões do Windows** (via `psutil`) | *Qual programa* está conectado *a qual endereço* | nada |
| **Captura de pacotes** (via Npcap, o driver do Wireshark) | *Quantos bytes* passaram e *qual o nome do site* | Npcap instalado |

Sem o Npcap o app continua funcionando: mostra os programas e com quem eles
conversam, só não mede o volume de dados.

## O ciclo de 2 segundos

Tudo acontece num laço que roda a cada **2 segundos**, em segundo plano,
mesmo com nenhuma página aberta (`api.py`, função `tick`):

1. **Lê as conexões abertas** e a qual programa cada uma pertence.
2. **Recolhe os bytes capturados** desde a última volta e atribui cada um ao
   programa dono da conexão.
3. **Monta o resumo**: agrupa por programa, identifica a empresa e o país de cada
   destino, soma o tráfego e calcula a velocidade.
4. **Aplica as regras de alerta** sobre esse resumo.
5. **Grava** no histórico o que cada programa trocou e os alertas vistos.
6. **Notifica** no Windows os alertas novos ou que pioraram.

Quando a página pede `/api/snapshot`, o coletor faz essa mesma volta na hora e
devolve o resultado, além da velocidade dos últimos ~5 minutos para o gráfico ao vivo.

## As peças

### 1. Quem conversa com quem: `collector.py`

Pergunta ao Windows a lista de conexões abertas (o mesmo que o `netstat -b`
mostra) e descobre o nome e o caminho do executável de cada uma. Conexões já
encerradas (`TIME_WAIT`) são ignoradas: o Windows só as mantém por alguns
segundos e elas não têm mais dono.

Também monta um mapa **porta local → programa**, incluindo portas UDP. É esse
mapa que permite saber de quem são os bytes que a captura vê.

### 2. Bytes e nomes de sites: `sniffer.py`

Uma thread por placa de rede lê os pacotes pelo Npcap. Para cada pacote, o
coletor lê **só os cabeçalhos** (IP, TCP/UDP) e anota: qual conexão é, se o
pacote saiu ou chegou ao PC e o tamanho dele.

Além dos tamanhos, ele aproveita os dois únicos lugares onde o **nome do site**
trafega em texto aberto:

- **Resposta do DNS** – quando um programa pergunta "qual o IP de
  `www.youtube.com`?", a resposta liga o IP ao nome.
- **SNI do TLS** – no início de toda conexão HTTPS o navegador diz em texto
  aberto com qual site quer falar.

O **conteúdo** dos pacotes nunca é guardado nem lido; o resto do HTTPS é
criptografado de qualquer forma.

Decisões que importam:

- **Leitura direta da biblioteca do Npcap**, não pelo scapy: lendo pelo scapy, o
  coletor perdia ~55% dos pacotes em downloads rápidos. Lendo direto, nenhum.
- **Só os primeiros 2048 bytes** de cada pacote são copiados – o tamanho real
  vem do cabeçalho IP, e 2048 bytes bastam para o SNI.
- **Buffer de 8 MB por placa** na memória do kernel. Mais que isso não melhorou
  nada e aumentaria o uso de memória não paginada do Windows.

### 3. Bytes → programa: `usage.py`

A captura entrega "a conexão local 50000 ↔ 142.250.79.46:443 recebeu 1,2 MB".
O `usage` olha o mapa porta → programa e soma esses bytes no programa certo,
e também por destino. Com o tempo entre duas voltas, calcula a velocidade.

Se a porta já fechou antes da volta seguinte (conexões muito curtas), não há
mais como saber o dono: esses bytes vão para **"Programas já encerrados"**.

Os totais são mantidos depois que a conexão fecha – um programa que baixou
50 MB e terminou continua aparecendo com os 50 MB.

### 4. De quem é cada IP: `ipdb.py`, `resolver.py`, `friendly.py`

Um IP sozinho não diz nada a um leigo. O coletor tenta, nesta ordem:

1. **Nome do site** visto pela captura (DNS/SNI) – ex.: `mail.google.com`.
2. **DNS reverso** – pergunta ao DNS o nome do servidor (ex.: `…1e100.net`).
   Feito em segundo plano e guardado em cache, para não travar nada.
3. **Base local IP → empresa** (`backend/data/ip2asn-combined.tsv.gz`, do
   iptoasn.com): diz a qual rede o IP pertence e o país de registro, mesmo sem
   nome nenhum. Fica no PC – nenhum IP é enviado para fora.

O `friendly.py` traduz tudo para português: `chrome.exe` → "Google Chrome",
`1e100.net` → "Google", `AMAZON-02` → "Amazon (AWS)", porta 443 → "Conexão
segura (HTTPS)". Também marca destinos que são **rastreadores** conhecidos.

> O país é o de **registro da rede**, não onde o servidor está fisicamente –
> um servidor do Google em São Paulo aparece como "Estados Unidos".

### 5. Alertas: `alerts.py`

Regras simples aplicadas ao resumo de cada volta. Cada alerta diz o que
aconteceu e o que fazer, e tem um nível:

| Regra | Nível |
|---|---|
| Programa rodando de Downloads, Temp, Lixeira ou pasta Pública e usando a internet | Atenção; Perigo se enviou ≥ 1 MB |
| Programa desconhecido enviando ≥ 10 MB, ou ≥ 1 MB/s agora | Atenção; Perigo a partir de 100 MB |
| Qualquer programa enviando ≥ 1 MB para servidores não identificados | Atenção |
| Programa conhecido enviando ≥ 200 MB e mais do que recebe (ex.: backup) | Informação |
| Conversa com rastreadores conhecidos | Informação |

O coletor **lembra o caminho** de cada programa já visto, para que um alerta
de "pasta suspeita" não desapareça quando o programa termina de enviar e fecha.

### 6. Avisos do Windows: `notifier.py`

Alertas de Atenção e Perigo viram notificações nativas do Windows, mostradas
pelo PowerShell (por isso aparecem como "Windows PowerShell"). Cada alerta
notifica uma vez – de novo só se piorar –, com no máximo 5 por minuto.

O texto do alerta contém o **nome do programa**, que um malware controla. Por
isso ele nunca entra no comando: vai escapado como XML pela entrada padrão de
um script fixo, o que impede injeção de comandos por um nome de arquivo malicioso.

### 7. Histórico: `history.py`

Um arquivo SQLite em `backend/data/history.sqlite3` guarda:

- **uso por programa, por hora** (bytes enviados e recebidos);
- **cada alerta visto**, com o pior nível e quando foi visto pela primeira e
  última vez.

Os dados mais antigos que **90 dias** são apagados automaticamente.

### 8. A API: `api.py`

Servidor web local (FastAPI) que só aceita conexões do próprio PC
(`127.0.0.1`). Também entrega os arquivos da interface já compilada.

| Rota | O que devolve |
|---|---|
| `GET /api/snapshot` | Programas, destinos, tráfego, alertas, velocidade dos últimos minutos, uso de hoje e o estado de cada peça |
| `GET /api/history?days=1\|7\|30` | Resumo do período: série por hora/dia, ranking de programas e alertas |
| `GET /api/health` | Se o coletor, a captura e a base de IPs estão funcionando |

## Rodando escondido com o Windows

`autostart.py` registra o coletor na chave de inicialização **do seu usuário**
(`HKCU\…\Run`), sem precisar de administrador. No login, o Windows roda
`pythonw.exe start_collector.pyw` – a versão do Python sem janela. Sem terminal,
os registros vão para `backend/data/collector.log` (até 3 MB).

## Privacidade

- Tudo fica no PC: a API só escuta em `127.0.0.1` e nenhum dado é enviado
  para serviços externos – nem os IPs (a base de empresas é local).
- O conteúdo dos pacotes nunca é guardado; só tamanhos e os nomes de sites que
  já trafegam em texto aberto.

## Limitações

- É um **monitor, não um antivírus**: um malware que se injeta num programa
  legítimo aparece com o nome desse programa, e rootkits podem esconder
  conexões do próprio Windows.
- Os bytes contados são os que passaram na rede, com cabeçalhos e
  retransmissões: um download de 47,7 MB aparece como ~50 MB.
- Com o DNS criptografado (ex.: "Real Site" do Avast), o nome dos sites vem só
  do SNI; conexões QUIC (HTTP/3) ficam só com o nome da empresa.
- O histórico só cobre o tempo em que o coletor estava rodando.

## Mapa dos arquivos

| Arquivo | Papel |
|---|---|
| `wiresharkeasy/api.py` | Monta tudo, roda o ciclo de 2 s e serve a API |
| `wiresharkeasy/collector.py` | Conexões do Windows e o resumo por programa |
| `wiresharkeasy/sniffer.py` | Captura pelo Npcap: bytes por conexão, DNS e SNI |
| `wiresharkeasy/usage.py` | Soma bytes por programa e calcula velocidades |
| `wiresharkeasy/ipdb.py` | Base local IP → empresa e país |
| `wiresharkeasy/resolver.py` | DNS reverso em segundo plano |
| `wiresharkeasy/friendly.py` | Traduções para português e lista de rastreadores |
| `wiresharkeasy/alerts.py` | Regras de alerta |
| `wiresharkeasy/notifier.py` | Notificações do Windows |
| `wiresharkeasy/history.py` | Histórico em SQLite |
| `wiresharkeasy/autostart.py` | Liga/desliga o início com o Windows |
| `wiresharkeasy/__main__.py` | Ponto de entrada (`python -m wiresharkeasy`) |
| `start_collector.pyw` | Lançador sem janela usado no login |
| `wiresharkeasy/e2e_server.py`, `e2e_server.py` | Servidor dos testes e2e, com dados de cenário em vez da rede real |
