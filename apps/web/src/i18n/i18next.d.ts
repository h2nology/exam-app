import 'i18next';
import type { resources } from './resources';

// 让 t() 只接受存在的键
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: (typeof resources)['zh-CN'];
  }
}
