# Efeitos Sonoros Customizados — UBF 98

Agora você pode colocar seus próprios sons (socos, impactos, falas, efeitos estilo **JoJo** para Supers e Supremos individuais, etc.) direto pelo GitHub!

## Como usar (3 passos)

1. Suba seu arquivo de áudio (`.mp3`, `.wav`, `.ogg` ou `.m4a`) para a pasta certa:
   - **`assets/sfx/hit/`** → sons gerais de luta (soco fraco, soco forte, defesa, parry, K.O., etc.)
   - **`assets/sfx/supers/`** → som individual ao soltar o **SUPER** de cada lutador
   - **`assets/sfx/supremes/`** → som individual ao ativar (`<id>`) e ao executar após vencer o pedra-papel-tesoura (`<id>_exec`) o **SUPREMO** de cada lutador
2. Abra o arquivo **[`assets/sfx/manifest.json`](manifest.json)** no GitHub e substitua `null` pelo caminho do arquivo entre aspas. Exemplo:
   ```json
   "hit_light": "hit/hit_light.mp3",
   "hit_heavy": "hit/hit_heavy.mp3",
   ```
   ```json
   "supers": {
     "jobson": "supers/jobson.mp3",
     "motohacker": "supers/motohacker.mp3"
   },
   "supremes": {
     "bruxo": "supremes/bruxo_intro.mp3",
     "bruxo_exec": "supremes/bruxo_exec.mp3"
   }
   ```
3. Tudo que continuar como `null` continua tocando automaticamente o som arcade sintetizado padrão (sem nenhum erro).

> **Dica:** Para socos e golpes rápidos (`hit_light`, `hit_heavy`, `whoosh`), prefira áudios curtos (0.1s–0.4s) e sem silêncio no início para responder instantaneamente!

---

## IDs dos personagens (para `supers/` e `supremes/`)

| ID no `manifest.json` | Personagem |
|---|---|
| `stinky` | Pano de Pia |
| `kazan` | Kazan |
| `ratmaster` | Danilo (Rat Master) |
| `longneck` | Secão (Long Neck) |
| `jobson` | Jobson |
| `superautista` | Super Autista |
| `kadu` | Kadu |
| `trespernas` | Três Pernas |
| `motohacker` | O Motohacker |
| `anaobombado` | Anão Bombado |
| `bruxo` | Bruxo Illuminatti |
| `demonio` | Demônio (Boss Fase 2) |

---

## Chaves de sons gerais (`hit/`)

| Chave | Quando toca |
|---|---|
| `hit_light` | Soco / golpe fraco acertando |
| `hit_heavy` | Soco / golpe forte acertando |
| `whoosh` | Golpe no ar (errado) |
| `block` | Golpe defendido |
| `parry` | Parry perfeito |
| `counter_hit` | Counter hit |
| `armor_clang` | Super Armor absorvendo golpe (pesados) |
| `special` | Golpe especial |
| `super_flash` | Flash de **SUPER** (fallback quando o lutador não tem som próprio em `supers`) |
| `supreme_flash` | Início de **SUPREMO** (fallback quando o lutador não tem som próprio em `supremes`) |
| `super_clash_finish` | Explosão final do Clash de Supers / clímax de Supremos |
| `clash` | Choque de golpes / Clash |
| `guard_crush` | Quebra de guarda |
| `guard_cancel` | Cancelamento na defesa |
| `throw_impact` | Impacto de agarrão |
| `wall_bounce` | Quique na parede |
| `max_mode` | Ativar MAX Mode |
| `risk_cancel` | Risk Cancel |
| `jump` | Pulo |
| `dash` | Dash |
| `round_start` | Início do round |
| `ko` | K.O. normal |
| `super_ko.mp3` | Finalização visceral com SUPER (*BRUTAL K.O.!*) |
| `visceral_explosion` | Explosão visceral |
| `win` | Vitória |
| `menu_move` | Mover cursor no menu |
| `menu_select` | Confirmar no menu |
| `electric_shock` | Choque elétrico |
| `whistle` | Assobio da boiada (Secão) |
| `stampede_hoof` | Casco / pisoteio (Secão) |
| `moto_horn` | Buzina de moto (Motohacker) |
| `moto_rev` | Ronco de moto (Motohacker) |
| `fake_natty_crash` | Som engraçado do debuff *FAKE NATTY!* (Anão Bombado) |
