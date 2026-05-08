import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  animate,
  createTimer,
  createTimeline,
  stagger,
  random,
  splitText,
  scrambleText,
  createDraggable,
  createLayout,
  createSpring,
  utils,
  easings,
  TextSplitter,
} from "animejs";

const server = new Server(
  { name: "animejs-mcp", version: "1.0.0" },
  { capabilities: {} }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "create_timer",
      description: "Create a timer that can trigger callbacks after delay/duration",
      inputSchema: {
        type: "object",
        properties: {
          delay: { type: "number", description: "Delay before timer starts (ms)" },
          autoplay: { type: "boolean", description: "Start automatically" },
        },
      },
    },
    {
      name: "timer_pause",
      description: "Pause a timer or animation",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Instance ID to pause" },
        },
      },
    },
    {
      name: "timer_resume",
      description: "Resume a paused timer or animation",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Instance ID to resume" },
        },
      },
    },
    {
      name: "timer_seek",
      description: "Seek to a specific time position",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Instance ID" },
          time: { type: "number", description: "Time position in ms" },
        },
      },
    },
    {
      name: "timer_restart",
      description: "Restart a timer or animation",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Instance ID to restart" },
        },
      },
    },
    {
      name: "timer_complete",
      description: "Complete a timer or animation immediately",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Instance ID to complete" },
        },
      },
    },
    {
      name: "timer_reverse",
      description: "Reverse a timer or animation",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Instance ID to reverse" },
        },
      },
    },
    {
      name: "create_animation",
      description: "Create an animation targeting CSS selectors, DOM elements, or JavaScript objects",
      inputSchema: {
        type: "object",
        properties: {
          targets: {
            type: "object",
            description: "Target specification: css selector, elements array, or objects array",
            properties: {
              css: { type: "string", description: "CSS selector string" },
              elements: { type: "array", items: { type: "string" }, description: "DOM element references" },
              objects: { type: "array", items: { type: "object" }, description: "JavaScript objects to animate" },
            },
          },
          to: { type: "object", description: "End values for properties" },
          from: { type: "object", description: "Start values for properties" },
          keyframes: { type: "array", description: "Array of keyframe objects" },
          delay: { type: "number", description: "Delay before animation starts (ms)" },
          duration: { type: "number", description: "Duration of animation (ms)" },
          ease: { type: "string", description: "Easing function name" },
          loop: { type: "number", description: "Number of loops (true for infinite)" },
          alternate: { type: "boolean", description: "Reverse direction on each loop" },
          reversed: { type: "boolean", description: "Play in reverse" },
          autoplay: { type: "boolean", description: "Start automatically" },
        },
      },
    },
    {
      name: "animation_play",
      description: "Play an animation",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Animation instance ID" },
        },
      },
    },
    {
      name: "animation_pause",
      description: "Pause an animation",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Animation instance ID" },
        },
      },
    },
    {
      name: "animation_seek",
      description: "Seek animation to a time position",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "string", description: "Animation instance ID" },
          time: { type: "number", description: "Time position in ms" },
        },
      },
    },
    {
      name: "create_timeline",
      description: "Create a timeline for sequencing animations",
      inputSchema: {
        type: "object",
        properties: {
          delay: { type: "number", description: "Timeline delay (ms)" },
          autoplay: { type: "boolean", description: "Start automatically" },
        },
      },
    },
    {
      name: "timeline_add",
      description: "Add an animation to timeline at position",
      inputSchema: {
        type: "object",
        properties: {
          timelineId: { type: "string", description: "Timeline instance ID" },
          animationId: { type: "string", description: "Animation instance ID to add" },
          position: { type: "number", description: "Time position in timeline (ms)" },
        },
      },
    },
    {
      name: "timeline_label",
      description: "Add a label at a specific time position",
      inputSchema: {
        type: "object",
        properties: {
          timelineId: { type: "string", description: "Timeline instance ID" },
          label: { type: "string", description: "Label name" },
          position: { type: "number", description: "Time position in timeline (ms)" },
        },
      },
    },
    {
      name: "get_easing",
      description: "Get built-in easing function or create custom easing",
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Easing name (e.g., 'easeInOutQuad', 'linear', 'spring')" },
        },
      },
    },
    {
      name: "create_stagger",
      description: "Create stagger values for batch animations",
      inputSchema: {
        type: "object",
        properties: {
          start: { type: "number", description: "Start value" },
          from: { type: "number", description: "From value (index or 'first', 'last', 'center')" },
          grid: { type: "array", items: { type: "number" }, description: "Grid dimensions [cols, rows]" },
          axis: { type: "string", enum: ["x", "y"], description: "Grid axis" },
          reversed: { type: "boolean", description: "Reverse direction" },
        },
      },
    },
    {
      name: "split_text",
      description: "Split text into animatable units",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Text to split" },
        },
      },
    },
    {
      name: "scramble_text",
      description: "Create text scrambler",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Text to reveal" },
          chars: { type: "string", description: "Character set for scrambling" },
          revealRate: { type: "number", description: "Reveal rate per character" },
        },
      },
    },
    {
      name: "create_draggable",
      description: "Create a draggable element with physics",
      inputSchema: {
        type: "object",
        properties: {
          element: { type: "string", description: "CSS selector" },
          x: { type: "boolean", description: "Enable X axis dragging" },
          y: { type: "boolean", description: "Enable Y axis dragging" },
          snap: { type: "array", items: { type: "number" }, description: "Snap points" },
        },
      },
    },
    {
      name: "animate_layout",
      description: "Animate layout changes (enter, exit, swap)",
      inputSchema: {
        type: "object",
        properties: {
          elements: { type: "array", items: { type: "string" }, description: "Elements to animate" },
          type: { type: "string", enum: ["enter", "exit", "swap"], description: "Animation type" },
          duration: { type: "number", description: "Duration in ms" },
        },
      },
    },
    {
      name: "convert_ease",
      description: "Convert anime.js easing to WAAPI format",
      inputSchema: {
        type: "object",
        properties: {
          easing: { type: "string", description: "Easing name or function" },
        },
      },
    },
    {
      name: "get_random",
      description: "Generate random values",
      inputSchema: {
        type: "object",
        properties: {
          min: { type: "number", description: "Minimum value" },
          max: { type: "number", description: "Maximum value" },
          count: { type: "number", description: "Number of values to generate" },
        },
      },
    },
  ],
}));

const instances = new Map<string, unknown>();

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "create_timer": {
        const timer = createTimer({
          delay: (args as { delay?: number }).delay || 0,
          autoplay: (args as { autoplay?: boolean }).autoplay ?? true,
        });
        const id = `timer_${Date.now()}`;
        instances.set(id, timer);
        return { content: [{ type: "text", text: JSON.stringify({ id, status: "created" }) }] };
      }

      case "timer_pause": {
        const timer = instances.get((args as { instanceId: string }).instanceId) as ReturnType<typeof createTimer>;
        timer?.pause();
        return { content: [{ type: "text", text: JSON.stringify({ status: "paused" }) }] };
      }

      case "timer_resume": {
        const timer = instances.get((args as { instanceId: string }).instanceId) as ReturnType<typeof createTimer>;
        timer?.resume();
        return { content: [{ type: "text", text: JSON.stringify({ status: "resumed" }) }] };
      }

      case "timer_seek": {
        const { instanceId, time } = args as { instanceId: string; time: number };
        const timer = instances.get(instanceId) as ReturnType<typeof createTimer>;
        timer?.seek(time);
        return { content: [{ type: "text", text: JSON.stringify({ time }) }] };
      }

      case "timer_restart": {
        const timer = instances.get((args as { instanceId: string }).instanceId) as ReturnType<typeof createTimer>;
        timer?.restart();
        return { content: [{ type: "text", text: JSON.stringify({ status: "restarted" }) }] };
      }

      case "timer_complete": {
        const timer = instances.get((args as { instanceId: string }).instanceId) as ReturnType<typeof createTimer>;
        timer?.complete();
        return { content: [{ type: "text", text: JSON.stringify({ status: "completed" }) }] };
      }

      case "timer_reverse": {
        const timer = instances.get((args as { instanceId: string }).instanceId) as ReturnType<typeof createTimer>;
        timer?.reverse();
        return { content: [{ type: "text", text: JSON.stringify({ status: "reversed" }) }] };
      }

      case "create_animation": {
        const { targets, ...rest } = args as {
          targets: { css?: string; elements?: string[]; objects?: Record<string, unknown>[] };
          to?: Record<string, unknown>;
          from?: Record<string, unknown>;
          keyframes?: Record<string, unknown>[];
          delay?: number;
          duration?: number;
          ease?: string;
          loop?: boolean | number;
          alternate?: boolean;
          reversed?: boolean;
          autoplay?: boolean;
        };

        let resolvedTargets: string | Element[] | Record<string, unknown>[];
        if (targets.css) {
          resolvedTargets = targets.css;
        } else if (targets.elements) {
          resolvedTargets = targets.elements as unknown as Element[];
        } else if (targets.objects) {
          resolvedTargets = targets.objects;
        } else {
          resolvedTargets = "*";
        }

        const anim = animate(resolvedTargets, rest as Record<string, unknown>);
        const id = `anim_${Date.now()}`;
        instances.set(id, anim);
        return { content: [{ type: "text", text: JSON.stringify({ id, status: "created" }) }] };
      }

      case "animation_play": {
        const anim = instances.get((args as { instanceId: string }).instanceId) as ReturnType<typeof animate>;
        anim?.play();
        return { content: [{ type: "text", text: JSON.stringify({ status: "playing" }) }] };
      }

      case "animation_pause": {
        const anim = instances.get((args as { instanceId: string }).instanceId) as ReturnType<typeof animate>;
        anim?.pause();
        return { content: [{ type: "text", text: JSON.stringify({ status: "paused" }) }] };
      }

      case "animation_seek": {
        const { instanceId, time } = args as { instanceId: string; time: number };
        const anim = instances.get(instanceId) as ReturnType<typeof animate>;
        anim?.seek(time);
        return { content: [{ type: "text", text: JSON.stringify({ time }) }] };
      }

      case "create_timeline": {
        const tl = createTimeline({
          delay: (args as { delay?: number }).delay || 0,
          autoplay: (args as { autoplay?: boolean }).autoplay ?? true,
        });
        const id = `timeline_${Date.now()}`;
        instances.set(id, tl);
        return { content: [{ type: "text", text: JSON.stringify({ id, status: "created" }) }] };
      }

      case "timeline_add": {
        const { timelineId, animationId, position } = args as {
          timelineId: string;
          animationId: string;
          position?: number;
        };
        const tl = instances.get(timelineId) as ReturnType<typeof createTimeline>;
        const anim = instances.get(animationId);
        if (tl && anim) {
          const animParams = (anim as Record<string, unknown>).initial || {};
          tl.add("*", animParams, position);
        }
        return { content: [{ type: "text", text: JSON.stringify({ status: "added", position }) }] };
      }

      case "timeline_label": {
        const tl = instances.get((args as { timelineId: string }).timelineId) as ReturnType<typeof createTimeline>;
        const { label, position } = args as { label: string; position: number };
        tl.label(label, position);
        return { content: [{ type: "text", text: JSON.stringify({ label, position }) }] };
      }

      case "get_easing": {
        const { name: easingName } = args as { name: string };
        return { content: [{ type: "text", text: JSON.stringify({ easing: easingName }) }] };
      }

      case "create_stagger": {
        const { start, from, grid, axis, reversed } = args as {
          start?: number;
          from?: number | "first" | "last" | "center" | "random";
          grid?: number[];
          axis?: "x" | "y";
          reversed?: boolean;
        };
        const staggerParams = { from, grid, axis, reversed };
        const staggerFn = stagger(start || 0, staggerParams);
        return { content: [{ type: "text", text: JSON.stringify({ staggerFn: String(staggerFn) }) }] };
      }

      case "split_text": {
        const { text } = args as { text: string };
        const split = splitText(text);
        return { content: [{ type: "text", text: JSON.stringify({ split }) }] };
      }

      case "scramble_text": {
        const { text, chars, revealRate } = args as {
          text?: string;
          chars?: string;
          revealRate?: number;
        };
        const sc = scrambleText({ text, chars });
        const id = `scramble_${Date.now()}`;
        instances.set(id, sc);
        return { content: [{ type: "text", text: JSON.stringify({ id, status: "created" }) }] };
      }

      case "create_draggable": {
        const { element, x, y, snap } = args as {
          element: string;
          x?: boolean;
          y?: boolean;
          snap?: number[];
        };
        const draggable = createDraggable(element, { x, y, snap });
        const id = `draggable_${Date.now()}`;
        instances.set(id, draggable);
        return { content: [{ type: "text", text: JSON.stringify({ id, status: "created" }) }] };
      }

      case "animate_layout": {
        const { elements, duration } = args as {
          elements: string;
          duration?: number;
        };
        const layout = createLayout(elements as unknown as Parameters<typeof createLayout>[0], {
          duration,
        });
        const id = `layout_${Date.now()}`;
        instances.set(id, layout);
        return { content: [{ type: "text", text: JSON.stringify({ id, status: "created" }) }] };
      }

      case "convert_ease": {
        const { easing } = args as { easing: string };
        return { content: [{ type: "text", text: JSON.stringify({ convertedEasing: easing }) }] };
      }

      case "get_random": {
        const { min = 0, max = 1, count = 1 } = args as { min?: number; max?: number; count?: number };
        const values = Array.from({ length: count }, () => random(min, max));
        return { content: [{ type: "text", text: JSON.stringify({ values }) }] };
      }

      default:
        return { content: [{ type: "text", text: "Unknown tool" }], isError: true };
    }
  } catch (error) {
    return {
      content: [{ type: "text", text: JSON.stringify({ error: String(error) }) }],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
