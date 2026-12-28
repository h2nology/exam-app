import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** 禁止从某些目录或包引入，用来保证架构规定的依赖方向（ADR-0015） */
const forbidImports = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns }],
});
const layers = (names, message) => ({ regex: `^\\.{1,2}/(.*/)?(${names})(/|\\.ts$)`, message });
const dataAccess = {
  regex: '^(drizzle-orm|pg|@aws-sdk)(/|$)',
  message: '只有 infra 能使用 Drizzle、pg 和 AWS SDK。',
};

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/coverage/',
    '**/cdk.out/',
    'e2e/.features-gen/',
    'e2e/playwright-report/',
    'e2e/test-results/',
    '**/*.gen.ts',
    // 由 shadcn CLI 添加，不手工修改（ADR-0005）
    'apps/web/src/components/ui/',
    // 设计工具，不是产品代码
    'design-workbench/',
    'scrum/',
  ]),
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // 扩充第三方库的类型时必须用 interface
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    rules: forbidImports({
      regex: '(^@exam/api|/apps/api/|(^|/)\\.\\./api/src)',
      message: '前端不引用后端的源代码，类型从 openapi.yaml 生成。',
    }),
  },
  {
    files: ['apps/web/src/routes/**'],
    rules: {
      // TanStack Router 用抛出 redirect() 和 notFound() 来跳转
      '@typescript-eslint/only-throw-error': 'off',
    },
  },
  {
    files: ['apps/api/src/*.ts'],
    rules: forbidImports(dataAccess),
  },
  {
    files: ['apps/api/src/domain/**'],
    rules: forbidImports(
      { regex: '^[^.]', message: 'domain 不依赖外部库。' },
      layers('routes|usecases|infra|app|main|settings', 'domain 不依赖其他层。'),
    ),
  },
  {
    files: ['apps/api/src/usecases/**'],
    rules: forbidImports(
      { regex: '^(@?hono)(/|$)', message: 'usecases 不依赖 Hono。' },
      dataAccess,
      layers('routes|infra|app|main', 'usecases 只依赖 domain；对外部的访问由 infra 实现。'),
    ),
  },
  {
    files: ['apps/api/src/routes/**'],
    rules: forbidImports(
      dataAccess,
      layers('infra|app|main', 'routes 只依赖 usecases 和 domain。'),
    ),
  },
  {
    files: ['apps/api/src/infra/**'],
    rules: forbidImports(
      { regex: '^(@?hono)(/|$)', message: '只有 routes 能使用 Hono。' },
      layers('routes|app|main', 'infra 只依赖 usecases 定义的接口和 domain。'),
    ),
  },
);
