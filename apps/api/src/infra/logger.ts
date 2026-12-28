import { DrizzleQueryError } from 'drizzle-orm/errors';
import { pino, type DestinationStream, type Logger } from 'pino';

export type { Logger };

const SENSITIVE_KEYS = [
  'password',
  'email',
  'accessToken',
  'refreshToken',
  'idToken',
  'authorization',
  'cookie',
  'set-cookie',
];

type LoggedError = {
  message: string;
  type?: string;
  code?: unknown;
  stack?: string;
  cause?: LoggedError;
};

/**
 * 只取出需要的字段。
 * Drizzle 的错误信息带有参数的值，pg 的 detail 带有冲突的值，都可能是邮箱等个人信息（宪法 R-002）。
 */
function serializeError(error: unknown): LoggedError {
  if (!(error instanceof Error)) return { message: String(error) };
  return {
    type: error.name,
    message: error instanceof DrizzleQueryError ? `Failed query: ${error.query}` : error.message,
    ...('code' in error && { code: error.code }),
    // 堆栈的开头会重复错误信息，所以只保留调用位置
    stack: (error.stack ?? '')
      .split('\n')
      .filter((line) => /^\s+at /.test(line))
      .join('\n'),
    ...(error.cause !== undefined && { cause: serializeError(error.cause) }),
  };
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
