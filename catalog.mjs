export const demoFailures = { orbit: '滑块故障', aspect: '换算故障' }

export const reviewedSubmissions = [
  {
    id: 'curated-anagnoraxis-network', role: 'author',
    url: 'https://net.anagnoraxis.com/', name: 'Anagnoraxis 网络检测', author: 'Anagnoraxis',
    type: '实用工具', language: '中文', device: '仅桌面', login: '无需登录',
    description: '按需查看浏览器出口、DNS 和 HTTPS 响应情况。检测时目标服务会看到连接地址，分享前可导出脱敏报告。',
    task: '进入连接质量页面，点击「采样 5 次 HTTPS 响应」。',
    expected: '查看五次对本站的 HTTPS 请求及耗时，了解本次连接的响应情况。',
    reviewedAt: '2026-12-25T06:13:35Z',
    reviewNote: '核对作者自荐、项目说明及公开隐私实现。本站 HTTPS 采样接口实测五次均返回 204。',
  },
]

export const sampleSubmission = {
  role: 'author', url: 'https://signal.example/lin/sampling/',
  name: '采样观察室', author: '林野', type: '科研演示', language: '中文', device: '手机与桌面', login: '无需登录',
  description: '同一条波形，为什么看起来变慢了？切换采样频率，观察采样点怎样拼出另一条曲线。',
  task: '把采样频率从 8 Hz 切换到 4 Hz。', expected: '原信号为 3 Hz，观测频率变为 1 Hz。',
}

export const catalog = [
  {
    id: 'orbit', name: '轨道实验室', author: 'Orbit Studio', type: '科研演示', language: '中文', theme: 'orbit',
    description: '拖动滑块改变一颗行星的公转速度，看看同一条轨道可以有多少种节奏。',
    task: '调整公转速度，查看读数与轨道动画的变化。', device: '手机与桌面',
  },
  {
    id: 'notes', name: '信号与系统笔记', author: '小窗笔记', type: '课程笔记', language: '中文', theme: 'notes',
    description: '用直观的图形和短例子读懂信号与系统。可以从采样、卷积或傅里叶变换任选一节。',
    task: '打开「采样」，阅读这一节的讲解。', device: '手机与桌面',
  },
  {
    id: 'palette', name: '色值工坊', author: 'Palette Works', type: '实用工具', language: '中文', theme: 'palette',
    description: '把 HEX 色值转成 RGB，对照一块实时更新的色样。给下一次网页配色留一个入口。',
    task: '输入 #34D399 并转换，得到 RGB 读数。', device: '手机与桌面',
  },
  {
    id: 'lights', name: '深夜点灯', author: 'Quiet Canvas', type: '互动创意', language: '中文', theme: 'lights',
    description: '在一扇安静的夜窗里随手点亮几盏灯，把城市变成你想看到的样子。',
    task: '点亮一扇窗，观察亮灯数量。', device: '手机与桌面',
  },
  {
    id: 'aspect', name: '画幅换算器', author: '方格纸工作室', type: '实用工具', language: '中文', theme: 'aspect',
    description: '给封面、海报或视频定尺寸。输入宽度，切换画幅比例，预览构图并算出最接近的整数像素高度。',
    task: '输入宽度 1200，选择 4:3，得到 1200 × 900 px。', device: '手机与桌面',
  },
]
