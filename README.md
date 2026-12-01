# Ludo 6

Ludo hexagonal para 2 a 6 jogadores: local (pessoas e bots no mesmo aparelho) e online por salas com código.

## Rodar

```
node server.js
```

Abra http://localhost:3000. Não há dependências para instalar (Node 18+).

## Jogar online com amigos

O servidor precisa estar num endereço que seus amigos alcancem:

- **Mesma rede Wi-Fi:** eles abrem `http://IP-DO-SEU-PC:3000`.
- **Internet:** publique a pasta num serviço que rode Node (Render, Railway, Fly.io…). Comando de início: `node server.js`. A porta vem da variável `PORT`.

Crie a sala, toque em **Copiar convite** e envie o link. Lugares vazios podem ser preenchidos com bots.

## Arquivos

- `server.js` — salas, turnos e validação das jogadas (o servidor é a autoridade; o cliente só pede "rolar" e "mover").
- `public/core.js` — regras, bots e ritmo da partida (compartilhado entre servidor e navegador).
- `public/game.js` — tabuleiro, animações, som sintetizado e interface.
