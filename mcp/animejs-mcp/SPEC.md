# Anime.js MCP Server Specification

## Overview
MCP server providing programmatic access to [anime.js v4](https://animejs.com) animation library via STDIO transport.

## Transport
- **Protocol**: STDIO (Model Context Protocol)
- **Mode**: Synchronous/blocking - tools wait for animation completion before returning

## Tools (25 total)

### Timer Tools
| Tool | Description |
|------|-------------|
| `create_timer` | Create a timer with delay and autoplay options |
| `timer_pause` | Pause a timer or animation |
| `timer_resume` | Resume a paused instance |
| `timer_seek` | Seek to specific time position (ms) |
| `timer_restart` | Restart from beginning |
| `timer_complete` | Complete immediately |
| `timer_reverse` | Play in reverse |

### Animation Tools
| Tool | Description |
|------|-------------|
| `create_animation` | Create animation on CSS selectors, DOM elements, or JS objects |
| `animation_play` | Play an animation |
| `animation_pause` | Pause an animation |
| `animation_seek` | Seek to time position |

### Timeline Tools
| Tool | Description |
|------|-------------|
| `create_timeline` | Create timeline for sequencing animations |
| `timeline_add` | Add animation/function at position |
| `timeline_label` | Add named label at time position |

### Utility Tools
| Tool | Description |
|------|-------------|
| `get_easing` | Get built-in easing or create custom |
| `create_stagger` | Create stagger values for batch delays |
| `split_text` | Split text into animatable units |
| `scramble_text` | Scramble text reveal animation |
| `create_draggable` | Create draggable with physics |
| `animate_layout` | Animate layout changes (enter/exit/swap) |
| `convert_ease` | Convert easing to WAAPI format |
| `get_random` | Generate random values |

## Animation Targets
- **CSS selectors**: `"div", ".class", "#id"`
- **DOM elements**: Element references or arrays
- **JavaScript objects**: `{ prop: value }` arrays
- **Mixed**: Combine selectors, elements, objects

## Keyframe Support
```json
{
  "keyframes": [
    { "translateX": 0, "opacity": 1 },
    { "translateX": 100, "opacity": 0.5 },
    { "translateX": 200, "opacity": 1 }
  ]
}
```

## Easing Functions
Built-in easings: `linear`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInQuint`, `easeOutQuint`, `easeInOutQuint`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInCirc`, `easeOutCirc`, `easeInOutCirc`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce`, `spring`

## Configuration
```json
{
  "mcpServers": {
    "animejs": {
      "command": "node",
      "args": ["mcp/animejs-mcp/dist/index.js"]
    }
  }
}
```

## Build
```bash
npm install
npm run build
```
