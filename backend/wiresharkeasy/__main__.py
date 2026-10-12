import uvicorn

if __name__ == "__main__":
    # So escuta no proprio PC: os dados de rede nao devem sair dele.
    uvicorn.run("wiresharkeasy.api:create_app", factory=True, host="127.0.0.1", port=8765)
