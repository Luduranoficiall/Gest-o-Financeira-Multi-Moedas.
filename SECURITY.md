# Política de Segurança — FinGlobal

Este documento descreve as medidas de segurança adotadas no projeto **FinGlobal** e as boas práticas obrigatórias para evitar o vazamento de chaves, credenciais ou dados financeiros sensíveis.

## Proteção de Segredos e Variáveis de Ambiente

- **Nenhuma credencial no código-fonte**: chaves de API, senhas, tokens e segredos **nunca** devem ser escritos diretamente no código-fonte (`src/`, `index.html` ou arquivos JSON versionados).
- **Uso exclusivo de `.env` local**: credenciais locais devem ficar apenas em um arquivo `.env` na raiz do projeto, que está protegido no `.gitignore`. Apenas o modelo sem valores reais (`.env.example`) é versionado.
- **Arquivos bloqueados no Git**: o `.gitignore` bloqueia automaticamente arquivos `.env*`, certificados e chaves privadas (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`), arquivos de credenciais JSON (`*credentials*.json`, `*service-account*.json`, `*secret*.json`), bancos locais (`*.db`, `*.sqlite`) e extratos exportados (`*.csv`).
- **Separação Cliente vs. Servidor**: apenas chaves públicas com escopo restrito ao navegador (como `VITE_GOOGLE_MAPS_API_KEY`) podem usar o prefixo `VITE_`. Chaves privadas de backend (como `GEMINI_API_KEY` ou credenciais de banco de dados) jamais devem receber o prefixo `VITE_`.

## Proteção da Chave do Google Maps Platform

Para evitar uso indevido ou custos inesperados em produção:

1. Acesse o [Google Cloud Console — Credenciais](https://console.cloud.google.com/google/maps-apis/credentials?utm_campaign=gmp_mcp_codeassist_v1_aistudio).
2. Em **Restrições de aplicativo**, selecione **Sites (Referenciadores HTTP)** e permita apenas seus domínios autorizados (por exemplo, `http://localhost:3000/*` em desenvolvimento e `https://seu-dominio.com/*` em produção).
3. Em **Restrições de API**, restrinja a chave apenas à **Maps JavaScript API** (e APIs explicitamente ativadas no projeto).
4. Caso suspeite que uma chave foi exposta em qualquer lugar público, **revogue e gere uma nova chave imediatamente** no console.

## Proteções Implementadas no Aplicativo

- **Validação de armazenamento local (`localStorage`)**: leitura protegida contra dados corrompidos ou inválidos com validação de tipos e moeda.
- **Proteção na exportação de extratos (CSV)**: sanitização automática de células contra injeção de fórmulas em planilhas (Excel/Google Sheets) e download seguro via `Blob` com liberação imediata de memória.
- **Modo Privacidade**: botão no cabeçalho para ocultar instantaneamente valores financeiros sensíveis na tela.
- **Política de Referrer restrita**: `<meta name="referrer" content="strict-origin-when-cross-origin" />` para não vazar caminhos internos em links externos.
- **Auditoria de dependências**: verificação contínua de vulnerabilidades conhecidas nos pacotes instalados.

## Como Reportar Problemas de Segurança

Caso identifique qualquer risco ou comportamento inseguro, não abra uma *issue* pública com detalhes exploráveis. Entre em contato diretamente com o mantenedor do repositório para correção coordenada.
