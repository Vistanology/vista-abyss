# VISTA: ABYSS — Beyond the Surface

Exploração e sobrevivência submarina por **Vistanology Interactive**.

Um jogo independente completo em **um único arquivo HTML** (`index.html`): motor Canvas 2D próprio, mundo procedural, seis biomas, submarino com física real, criaturas com IA, estação submarina, fabricação, progressão, narrativa e áudio procedural. Sem dependências, sem servidor, sem API — funciona offline depois de carregado.

## Jogar

Abra `index.html` em qualquer navegador moderno (Chrome, Safari, Firefox, Edge), no desktop ou no celular. Não há etapa de instalação.

- **Desktop:** WASD / setas para mover, `Shift` turbo, `E` interagir/coletar, `Q` sonar, `F` faróis, `Tab` inventário, `Esc` pausa.
- **Mobile:** joystick virtual analógico na esquerda, botões de ação na direita (interagir, sonar, turbo, faróis, inventário, pausa). Layout adaptativo com safe-area.

O ciclo principal: explorar → descobrir → coletar → sobreviver → retornar à estação → fabricar melhorias → alcançar regiões mais profundas. O objetivo final fica em **Origin**, abaixo de 3.000 m.

## Desenvolvimento

O código-fonte vive em `src/` (módulos JS + CSS + shell HTML). O entregável é gerado por um builder sem dependências:

```bash
node build.mjs
```

Isso concatena os módulos, na ordem definida em `build.mjs`, dentro de um único IIFE em `index.html`.

### Arquitetura (ABYSS ENGINE)

| Módulo | Responsabilidade |
| --- | --- |
| `config.js` | Constantes, biomas, recursos, melhorias, missões, espécies, presets de qualidade |
| `utils.js` | Matemática, RNG determinístico, ruído/fbm, helpers de cor e formatação |
| `save.js` | Salvamento em localStorage com validação, sanitização e recuperação de save corrompido |
| `audio.js` | Paisagem sonora procedural via Web Audio (ambiência por bioma, propulsores, sonar, criaturas) |
| `input.js` | Teclado, mouse e toque unificados; joystick com zona morta e pointer events |
| `world.js` | Geração procedural por chunks com seed determinística; tiles, decor, recursos e criaturas |
| `physics.js` | Inércia, arrasto, colisões círculo-tile, dano, pressão, energia, oxigênio, sonar, coleta |
| `particles.js` | Pool de partículas e sistema de iluminação (escuridão por profundidade, faróis, sonar, glow) |
| `entities.js` | Ativação/descarte por chunk e IA por espécie (patrulha, fuga, investigação, perseguição, telegraph) |
| `render.js` | Renderer: paralaxe, terreno orgânico, estação, Origin, submarino, criaturas, pós-efeitos |
| `systems.js` | Inventário, fabricação, missões e progressão/diário |
| `ui.js` | HUD, telas (título, pausa, inventário, doca, derrota, vitória), notificações e configurações |
| `engine.js` | Loop com timestep fixo, máquina de estados, PerformanceManager adaptativo e boot |

Simulação em timestep fixo (1/60 s) separada da renderização; descarte de entidades fora da câmera, pooling de partículas, cache LRU de chunks e resolução interna adaptativa (presets ECO / BALANCED / CINEMATIC).

### Auditoria

O jogo expõe `window.VISTA` (instância do GameEngine) para inspeção e testes automatizados: estado, jogador, stats, chunks, entidades, save e sistemas. Útil para auditoria de código e regressões sem alterar o jogo.

## Roadmap

| Fase | Codinome | Objetivo |
| --- | --- | --- |
| 00 | Genesis | Motor e primeira versão jogável |
| 01 | Fluidity | Física, controles e colisões |
| 02 | Biosphere | Ecossistema e inteligência artificial |
| 03 | Renaissance | Elevação gráfica e artística |
| 04 | Civilization | Bases, fabricação e narrativa |
| 05 | Leviathan | Chefões, perigos e eventos |
| 06 | Odyssey | Expansão do mundo |
| 07 | Infinity | Otimização, testes e publicação |

## Licença

Projeto proprietário da Vistanology Interactive. Todos os direitos reservados.