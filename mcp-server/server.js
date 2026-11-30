import pg from 'pg';
import { createToolHandler, tools as bookingTools } from '../src/mcp/tools.js';
import { geminiClient } from '../src/services/suggestions.js';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
const __dirname = import.meta.dirname;
const lectures = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'lectures.json'), 'utf8')
);

// The two original Exercise 1 tools.
const tools = [
  {
    name: 'find_lecture',
    description:
      'Return the title and topics of one course lecture by its number, 1 to 12. Use it when asked what a specific lecture covers.',
    inputSchema: {
      type: 'object',
      properties: {
        number: {
          type: 'integer',
          description: 'Lecture number, 1 to 12'
        }
      },
      required: ['number']
    }
  },
  {
    name: 'search_lectures',
    description:
      'Search course lecture titles and topics by keyword. Use this when someone wants to find which lectures discuss a subject.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: {
          type: 'string',
          description: 'Keyword to search for'
        }
      },
      required: ['keyword']
    }
  }
];

// Send JSON-RPC response
function send(reply) {
  process.stdout.write(JSON.stringify(reply) + '\n');
}

// Create a tool result
function textResult(id, text, isError = false) {
  return {
    jsonrpc: '2.0',
    id: id,
    result: {
      content: [
        {
          type: 'text',
          text: text
        }
      ],
      isError: isError
    }
  };
}

// Create a protocol error
function protocolError(id, code, message) {
  return {
    jsonrpc: '2.0',
    id: id,
    error: {
      code: code,
      message: message
    }
  };
}

// Convert lecture topics to text
function topicsOf(lecture) {
  return Array.isArray(lecture.topics)
    ? lecture.topics.join(', ')
    : String(lecture.topics || '');
}

// Handle incoming messages
async function handle(msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string'
      || (msg.id !== undefined && msg.id !== null && !['string', 'number'].includes(typeof msg.id))) {
    return protocolError(null, -32600, 'Invalid request');
  }

  if (msg.id === undefined || msg.method === 'notifications/initialized') return null;

  // Initialize handshake
  if (msg.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: '2025-11-25',
        capabilities: {
          tools: {}
        },
        serverInfo: {
          name: 'lab-booking',
          version: '0.1.0'
        }
      }
    };
  }

  // List tools
  if (msg.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        tools: [...tools, ...bookingTools]
      }
    };
  }

  // Call tools
  if (msg.method === 'tools/call') {
    const name = msg.params?.name;
    const args = msg.params?.arguments === undefined ? {} : msg.params.arguments;
    if (!args || typeof args !== 'object' || Array.isArray(args)) {
      return protocolError(msg.id, -32602, 'Tool arguments must be an object');
    }

    // Tool 1: Find lecture
    if (name === 'find_lecture') {

      if (!Number.isInteger(args.number)) {
        return protocolError(
          msg.id,
          -32602,
          'Lecture number must be an integer'
        );
      }

      const lecture = lectures.find(
        (l) => l.number === args.number
      );

      if (!lecture) {
        return textResult(
          msg.id,
          'There is no lecture ' + args.number +
          '. The course has lectures 1 to 12.',
          true
        );
      }

      return textResult(
        msg.id,
        'Lecture ' + lecture.number + ': ' +
        lecture.title + '. Topics: ' + topicsOf(lecture),
        false
      );
    }

    // Tool 2: Search lectures
    if (name === 'search_lectures') {

      if (
        typeof args.keyword !== 'string' ||
        args.keyword.trim() === ''
      ) {
        return protocolError(
          msg.id,
          -32602,
          'A keyword is required'
        );
      }

      const keyword = args.keyword.toLowerCase();

      const matches = lectures.filter((lecture) => {
        const text =
          lecture.title + ' ' + topicsOf(lecture);

        return text.toLowerCase().includes(keyword);
      });

      if (matches.length === 0) {
        return textResult(
          msg.id,
          'No lectures found for: ' + args.keyword,
          false
        );
      }

      const result = matches.map(
        (lecture) =>
          'Lecture ' + lecture.number + ': ' +
          lecture.title + '. Topics: ' + topicsOf(lecture)
      ).join('\n');

      return textResult(msg.id, result, false);
    }

    if (bookingTools.some(tool => tool.name === name)) {
      if (!callBookingTool) return textResult(msg.id, 'Booking database is not configured.', true);
      return { jsonrpc: '2.0', id: msg.id, result: await callBookingTool(name, args) };
    }

    // Unknown tool
    return protocolError(
      msg.id,
      -32602,
      'Unknown tool: ' + name
    );
  }

  // Unknown method
  return protocolError(
    msg.id,
    -32601,
    'Unknown method: ' + msg.method
  );
}

const pool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 })
  : null;
pool?.on('error', () => console.error('An idle MCP database connection failed.'));
const callBookingTool = pool ? createToolHandler(pool, process.env.MCP_SESSION_TOKEN, geminiClient({
  key: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL
})) : null;

// Read and respond sequentially, including calls that wait for PostgreSQL.
const lines = readline.createInterface({ input: process.stdin });
try {
  for await (const line of lines) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      send(protocolError(null, -32700, 'Parse error'));
      continue;
    }

    try {
      const reply = await handle(msg);
      if (reply) send(reply);
    } catch {
      if (msg?.id !== undefined) send(protocolError(msg.id, -32603, 'Internal error'));
    }
  }
} finally {
  await pool?.end();
}
