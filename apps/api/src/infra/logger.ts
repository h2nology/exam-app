import { DrizzleQueryError } from 'drizzle-orm/errors';
import { DatabaseError } from 'pg';
import { pino, type DestinationStream, type Logger } from 'pino';

export type { Logger };

const SENSITIVE_KEYS = [
  'password',
  'token',
  'email',
  'accessToken',
  'refreshToken',
  'idToken',
  'authorization',
  'cookie',
  'set-cookie',
];

/**
 * 只取出需要的字段（宪法 R-002）。
 * 以下错误的 message 会带有用户输入的原文，可能是邮箱或密码，所以不记录：
 * Drizzle 附带参数的值，pg 附带格式错误或冲突的值，JSON 解析附带原文的片段。
 */
function serializeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { message: String(error) };
  return {
    type: error.name,
    ...describe(error),
    // 堆栈的开头会重复错误信息，所以只保留调用位置
    stack: (error.stack ?? '')
      .split('\n')
      .filter((line) => /^\s+at /.test(line))
      .join('\n'),
    ...(error.cause !== undefined && { cause: serializeError(error.cause) }),
  };
}

function describe(error: Error): Record<string, unknown> {
  if (error instanceof DrizzleQueryError) return { message: `Failed query: ${error.query}` };
  if (error instanceof DatabaseError) {
    const { code, table, column, constraint } = error;
    return { code, table, column, constraint };
  }
  if (error instanceof SyntaxError) return {};
  return { message: error.message, ...('code' in error && { code: error.code }) };
}

/** 输出 JSON 日志。遮盖是第二道防线，调用方仍然不能把敏感信息传进来。 */
export function createLogger(destination?: DestinationStream): Logger {
  return pino(
    {
      base: null,
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (level) => ({ level }) },
      hooks: {
        // 没有写消息时，pino 会原样复制错误信息，绕过 serializeError
        logMethod(args: [obj: unknown, msg?: string, ...rest: unknown[]], method) {
          const [first, message] = args;
          if (typeof first === 'object' && message === undefined) args[1] = 'no message';
          method.apply(this, args);
        },
      },
      serializers: { err: serializeError },
      redact: ['', '*.', '*.*.'].flatMap((prefix) =>
        SENSITIVE_KEYS.map((key) => (prefix ? `${prefix.slice(0, -1)}["${key}"]` : `["${key}"]`)),
      ),
    },
    destination,
  );
}
