const webshowCampuses = [
  {
    "id":"zju","name":"浙江大学","aliases":"浙大 浙江大學 Zhejiang University","city":"杭州",
    "resources":[
      {"url":"https://muchili-code.github.io/link/index.html","title":"Muchili 的友链","checked":"2026-12-29"},
      {"url":"https://xw-soleil.github.io/link","title":"Soleil 的友链","checked":"2026-12-29"},
      {"url":"https://lh-0124.github.io/LHstudy/link/","title":"LH 的友链","checked":"2026-12-29"},
      {"url":"https://isshikihugh.github.io/zju-cs-asio/","title":"ZJU CS 资料索引","checked":"2026-12-29"}
    ],
    "sites":[
      {"url":"https://muchili-code.github.io/","title":"Muchili's Blog","topic":"独立博客","lang":"中文","checked":"2026-12-29","note":"从生物医学工程的课程笔记读起，再沿着 Muchili 的友链去同学家串门。","keywords":"慕迟离 Muchilli BME 人工智能"},
      {"url":"https://note.noughtq.top/","title":"NoughtQ 的笔记本","topic":"编程技术","lang":"中文","checked":"2026-12-29","note":"按编程语言、算法和系统翻笔记，首页还能跳去游戏开发分站。"},
      {"url":"https://xw-soleil.github.io/","title":"Soleil's Blog","topic":"独立博客","lang":"中文","checked":"2026-12-29","note":"按学期翻本科课程记录，或切到系列文章看物理与 Ubuntu。","evidence":"https://xw-soleil.github.io/about"},
      {"url":"https://bixingwu.com/mymkdocs/","title":"Bixing's Notebook","topic":"硬件工程","lang":"中文","checked":"2026-12-29","note":"从大二课程概览进入微电子笔记，收藏页另有常用网站。","evidence":"https://bixingwu.com/"},
      {"url":"https://lh-0124.github.io/LHstudy/","title":"LH 的资源小站","topic":"科学教育","lang":"中文","checked":"2026-12-29","note":"生物医学工程的课程心得、实验记录和生活分享，按课程分栏。","keywords":"BME"},
      {"url":"https://note.tonycrane.cc/","title":"鹤翔万里的笔记本","topic":"编程技术","lang":"中文","checked":"2026-12-29","note":"从 C++、Python 到开发运维，沿左侧目录找具体问题。","keywords":"TonyCrane","evidence":"https://github.com/TonyCrane"},
      {"url":"https://aprsev.github.io/","title":"Aprsev house","topic":"编程技术","lang":"中文","checked":"2026-12-29","note":"翻一翻 C 语言复习笔记，从基础语法读到抽象数据类型。","evidence":"https://github.com/Aprsev"},
      {"url":"https://rubisco-l.github.io/ls-corner-site/","title":"LS's Corner","topic":"独立博客","lang":"中文","checked":"2026-12-29","note":"课程心得、脑信号解码和硬件小项目之外，还有单独的骑行栏目。"},
      {"url":"https://note.slowist.top/","title":"Slowist's Note","topic":"科学教育","lang":"中文","checked":"2026-12-29","note":"信电、数学与计算机笔记放在一起，也能翻到作者的写作和收藏。"},
      {"url":"https://iiiiling.github.io/notebook/","title":"iiiiling 的 Notebook","topic":"硬件工程","lang":"中文","checked":"2026-12-29","note":"从数字电路和电网络分析，切换到 CS61A 的实验与作业记录。"},
      {"url":"https://jazzyzj.github.io/","title":"Space.JaZzyzJ","topic":"编程技术","lang":"英文","checked":"2026-12-29","note":"首页列出进阶数据结构与算法、深度生成模型的学习笔记。"},
      {"url":"https://note.jiepeng.tech/","title":"Jiepeng's notes","topic":"科学教育","lang":"中文","checked":"2026-12-29","note":"校内外计算机课程分开整理，首页推荐从数学建模和数值分析开始。"}
    ]
  },
  {
    "id":"pku","name":"北京大学","aliases":"北大 Peking University","city":"北京",
    "sites":[
      {"url":"https://hanlife02.com/","title":"Ethan","topic":"生活随笔","lang":"中文","checked":"2026-12-29","note":"沿时间轴翻云南游记、Mac 工具分享和生活随笔。","evidence":"https://hanlife02.com/about/"},
      {"url":"https://berumotto-mk.github.io/zh/","title":"berumotto-mk","topic":"独立博客","lang":"中文","checked":"2026-12-29","note":"从灵巧抓取的研究读到机器人公司的产品与技术路线。","keywords":"马凯 Kai Ma"},
      {"url":"https://alielie-9527.github.io/","title":"Alielie's Blog","topic":"编程技术","lang":"中文","checked":"2026-12-29","note":"按文章对照强化学习方法，或看看 Adam 和 AdamW 有什么区别。","evidence":"https://alielie-9527.github.io/about/"},
      {"url":"https://aphysickui.github.io/","title":"Akuiro","topic":"科学教育","lang":"英文","checked":"2026-12-29","note":"从计算凝聚态物理入门，了解晶格振动和热输运研究。"}
    ]
  },
  {
    "id":"thu","name":"清华大学","aliases":"清华 清華 Tsinghua University","city":"北京",
    "sites":[
      {"url":"https://zizhuo-wang.github.io/","title":"Zizhuo Wang","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"看学习算法怎样在真实机器人上验证，也可以转去摄影页。","keywords":"王子卓 具身智能"},
      {"url":"https://czyuyue.github.io/","title":"Yue Yu","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"长视频里发生过什么？从视频理解项目逛到博客和相册。"},
      {"url":"https://yinchenliu05.github.io/","title":"Yinchen Liu","topic":"科学教育","lang":"英文","checked":"2026-12-29","note":"从高维扩展图的研究介绍，读到理论计算机科学的论文列表。","keywords":"刘胤辰"},
      {"url":"https://knightnemo.github.io/","title":"Siqiao Huang","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"在主页切换不同照片，再了解作者的科研经历与近期工作。","keywords":"黄思乔"}
    ]
  },
  {
    "id":"sjtu","name":"上海交通大学","aliases":"上海交大 上交 上交大 Shanghai Jiao Tong University","city":"上海",
    "sites":[
      {"url":"https://hengyezhu.github.io/","title":"Hengye_Blog","topic":"编程技术","lang":"英文","checked":"2026-12-29","note":"从 MIND 模拟器示例了解海马神经回路如何接入全脑模型。","keywords":"神经科学 高性能计算"},
      {"url":"https://tt885.github.io/","title":"Jiale Zhang","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"地图服务里的路径规划与任务分配，另有户外活动专栏。","keywords":"张嘉乐"},
      {"url":"https://huangzheng05.github.io/","title":"Zheng’s Page","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"从自动驾驶到具身智能，看看机器人怎样使用视觉信息。","keywords":"Zheng Huang"},
      {"url":"https://yiyang-23.github.io/","title":"Yi Yang","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"机器人怎样抓取会变形的物体？从工程力学走进灵巧操作。"}
    ]
  },
  {
    "id":"fdu","name":"复旦大学","aliases":"复旦 復旦 Fudan University","city":"上海",
    "sites":[
      {"url":"https://jurrivhleon.github.io/","title":"Junyi Liao","topic":"科学教育","lang":"英文","checked":"2026-12-29","note":"从共形预测读起，沿首页的笔记索引探索高维统计。"},
      {"url":"https://yuhanchi.github.io/","title":"Yuhan Chi","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"关注不确定环境中的决策，研究与写作栏目分开浏览。","keywords":"池裕涵 数学 强化学习"},
      {"url":"https://peiyutong777.github.io/","title":"Peiyu Tong","topic":"科学教育","lang":"英文","checked":"2026-12-29","note":"从数学理论到算法实现，看数据科学里的优化问题。","keywords":"童培宇"},
      {"url":"https://yingqianhuang.github.io/","title":"Yingqian Huang","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"按项目查看机器人学习、三维视觉与生成模型评估。"}
    ]
  },
  {
    "id":"nju","name":"南京大学","aliases":"南大 Nanjing University","city":"南京",
    "sites":[
      {"url":"https://ryppppp.github.io/","title":"Yipeng Ren","topic":"地图旅行","lang":"中文","checked":"2026-12-29","note":"打开个人地图，沿坐标看旅行足迹、城市和照片。","keywords":"任奕澎 通信工程"},
      {"url":"https://nanxiang-git.github.io/","title":"张逸泽 · Yize Zhang","topic":"个人主页","lang":"中文","checked":"2026-12-29","note":"从学术阅读记录了解具身智能、智能体和模型评测。"},
      {"url":"https://walnutpz.github.io/","title":"WalnuTpz","topic":"编程技术","lang":"英文","checked":"2026-12-29","note":"在项目和博客之间切换，看看多模态模型与推理加速。","keywords":"Tong Wu"},
      {"url":"https://jianuocao.github.io/","title":"Jianuo Cao","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"首页可以听名字的读音，再看人形机器人的协作和控制项目。"}
    ]
  },
  {
    "id":"ustc","name":"中国科学技术大学","aliases":"中科大 中国科大 University of Science and Technology of China","city":"合肥",
    "sites":[
      {"url":"https://doufb.github.io/","title":"窦富缤 · Fubin Dou","topic":"科学教育","lang":"中文","checked":"2026-12-29","note":"翻计算数学笔记，了解三维重建中的物理约束和优化问题。"},
      {"url":"https://flying05.github.io/","title":"Linxiang Peng","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"从视频理解项目看视觉语言模型怎样寻找有用片段。"},
      {"url":"https://wanye1307.github.io/","title":"Qi Wu","topic":"科学教育","lang":"英文","checked":"2026-12-29","note":"从医学图像与文字的结合，读到模型怎样表达不确定性。"},
      {"url":"https://yuyangzhao06.github.io/","title":"Yuyang Zhao","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"看语言模型智能体如何推理，顺着项目介绍找到相关论文。"}
    ]
  },
  {
    "id":"xjtu","name":"西安交通大学","aliases":"西交 西安交大 西交大 Xi'an Jiaotong University","city":"西安",
    "sites":[
      {"url":"https://aeiou0123.github.io/","title":"Mengqi Wei","topic":"科学教育","lang":"英文","checked":"2026-12-29","note":"从计量经济与金融的研究项目，逛到笔记和个人博客。"},
      {"url":"https://alexandertsui.github.io/","title":"Bowen Cui","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"在智能制造与计算机的交叉处，看三维生成、世界模型和机器人感知。","keywords":"崔博文"},
      {"url":"https://jiaxuanzou0714.github.io/","title":"Jiaxuan Zou","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"从数学和统计出发，了解模型架构、数据与预训练规模的关系。","keywords":"邹嘉轩"},
      {"url":"https://shanhe321.github.io/","title":"Jinshan Liu","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"沿着精选论文列表了解怎样提高视频生成效率。","keywords":"刘锦山"}
    ]
  },
  {
    "id":"hit","name":"哈尔滨工业大学","aliases":"哈工大 哈工深 HITsz Harbin Institute of Technology 深圳","city":"哈尔滨",
    "sites":[
      {"url":"https://pactheman123.github.io/academic-page/","title":"Jiayu Xiao","topic":"编程技术","lang":"英文","checked":"2026-12-29","note":"从操作系统内核 Chronix 项目，读到机器学习系统的底层实现。"},
      {"url":"https://mukioxun.github.io/QixunTeng.github.io/","title":"Qixun Teng","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"从 Rust 内核项目到语音模型，看看语言之外的声音信息。","keywords":"滕奇勋"},
      {"url":"https://fx-hit.github.io/","title":"Fuxiang Yang","topic":"设计创作","lang":"英文","checked":"2026-12-29","note":"海报的版式怎样控制？从场景文字编辑看多模态生成研究。","keywords":"杨富祥"},
      {"url":"https://mikuz12.github.io/","title":"Zhiming Liu","topic":"个人主页","lang":"英文","checked":"2026-12-29","note":"按时间浏览研究动态，了解世界模型与具身智能。"}
    ]
  }
]
