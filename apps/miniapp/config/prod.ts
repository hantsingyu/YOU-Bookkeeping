import type { UserConfigExport } from '@tarojs/cli'

export default {
  env: {
    NODE_ENV: '"production"',
    API_ENV: '"prod"'
  },
  defineConstants: {},
  mini: {},
  h5: {}
} satisfies UserConfigExport
