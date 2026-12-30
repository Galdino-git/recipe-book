# Chez Nous

[Abrir o Chez Nous](https://chez-nous.discord-scheduler.workers.dev/) · [Instalar ou atualizar](https://chez-nous.discord-scheduler.workers.dev/instalar)

**Um livro de receitas para guardar a letra de quem ensinou e cozinhar em família.** O Chez Nous transforma páginas de caderno em receitas editáveis. Cada pessoa mantém um livro pessoal e escolhe quais receitas compartilhar com suas cozinhas.

<p align="center">
  <img src="docs/telas/livro.png" alt="Livro pessoal com busca e favoritos" width="30%">
  <img src="docs/telas/nova.png" alt="Cadastro manual ou por digitalização" width="30%">
  <img src="docs/telas/cozinhas.png" alt="Seleção de cozinhas para compartilhar uma receita" width="30%">
</p>

*Telas da versão 2.9.0 capturadas em testes com dados fictícios.*

## Como funciona

- **Do papel ao livro.** O OCR local lê texto impresso. Para manuscritos, duas leituras independentes ajudam a identificar divergências. O usuário revisa as medidas e escolhe as receitas quando há mais de uma na página.
- **Compartilhamento com autoria.** A cozinha recebe uma cópia com os créditos. As páginas digitalizadas e notas pessoais ficam no livro de origem. Quem sai da cozinha perde acesso ao acervo compartilhado.
- **Cozinhas privadas.** Os convites de cadastro e de cozinha são independentes. A administração do aplicativo controla os cadastros. Chef e Sous-chef gerenciam os convites de sua cozinha.
- **Chef da casa.** Conversas sobre ingredientes e preparo ficam acessíveis durante a navegação. O uso do assistente é contabilizado por pessoa.

## Arquitetura

| Camada | Implementação |
| --- | --- |
| Aplicativo | React Native e Expo para Android e web, com instalação na tela inicial do iPhone |
| Digitalização | Módulo Android em Kotlin, Tesseract.js na web e leitura de manuscritos pelo servidor |
| API | Cloudflare Workers, autenticação com senha e chaves de acesso, e-mail via SMTP |
| Persistência | Armazenamento local, Cloudflare D1 para dados e Workers KV para distribuição do APK |

## Executar e testar

Use Node.js 24 e npm. Na raiz do projeto, execute os comandos na ordem abaixo.

~~~sh
npm ci
npm test
npm run build:worker
npm run build:web
npm run test:ui
~~~

O teste de interface usa o Edge no Windows. Nos demais sistemas, instale o Chromium com `npx playwright install chromium` antes do último comando. O Playwright intercepta as requisições do navegador e executa o Worker com SQLite em memória. Os testes simulam e-mails e respostas da IA e exibem o diretório temporário das capturas.

Para explorar a interface, use `npm run web`. O servidor de desenvolvimento do Expo sozinho não fornece a API de autenticação. Para reproduzir os fluxos autenticados sem uma conta real, use a suíte de interface.

## Implantação própria

O código é público. O serviço em produção exige convite. O repositório não inclui cadastros reais, backups, chaves de assinatura ou credenciais de serviços.

- O Worker está em [cloud/worker.mjs](cloud/worker.mjs) e o esquema do banco em [cloud/schema.sql](cloud/schema.sql). Uma implantação independente requer seus próprios recursos, segredos e configuração inicial de administrador.
- Antes de distribuir uma cópia, ajuste o domínio dos links, as origens de autenticação, o identificador do aplicativo e os endereços nos scripts de distribuição e backup. Configure a URL HTTPS da API nativa em `EXPO_PUBLIC_MESA_URL`. Variáveis públicas do Expo são incorporadas ao aplicativo.
- Mantenha os segredos de e-mail, IA e proteção dos dados no servidor. Use uma assinatura Android própria. Os scripts de operação da instalação familiar permanecem privados.

As fotos de demonstração são do [Unsplash](https://unsplash.com/license). Os arquivos do OCR local acompanham a [licença do Tesseract.js](public/ocr/LICENSE.md).

## Publicação contínua

O [fluxo de produção](.github/workflows/main.yml) roda a cada atualização da `main` e também pode ser iniciado manualmente em **Actions → Publicar Chez Nous**. As execuções são serializadas. Se a branch avançar, a versão mais recente terá prioridade.

1. O GitHub Actions instala as dependências do lockfile, testa a API, compila o Worker, exporta o site e gera o APK.
2. O APK recebe um código crescente baseado no número da execução. A assinatura e o identificador precisam corresponder ao aplicativo já instalado.
3. O pipeline envia os arquivos para uma versão separada, confere as partes do APK e atualiza o Worker preservando os vínculos. A troca do site e do link de instalação usa um único registro do D1. Depois da ativação, a automação confere o HTML e o hash do download público.

Os segredos de assinatura e de envio ficam no ambiente `production`, restrito à `main`. A edição do Worker exige `CLOUDFLARE_API_TOKEN` com permissão de edição de scripts. Na ausência do token, só é possível atualizar o site e o APK se o Worker compilado já corresponder ao publicado. Migrações do banco exigem revisão separada. Para restaurar uma versão anterior, reverta a mudança na `main` e gere uma atualização com código Android maior.

O endereço público usa [um Worker de entrada](cloud/chez-nous.mjs) com o vínculo de serviço `APP` apontando para `a-mesa-familia`. O pipeline atualiza o serviço compartilhado. O endereço anterior permanece ativo para sessões existentes, dados locais e chaves de acesso.
