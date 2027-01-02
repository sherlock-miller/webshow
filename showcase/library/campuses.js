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
  },
  {
    "id":"hust","name":"华中科技大学","aliases":"华科 华中科大 HUST Huazhong University of Science and Technology","city":"武汉",
    "sites":[
      {"url":"https://lianmin-chen.github.io/","title":"Lianmin Chen","topic":"个人主页","lang":"中文、英文","checked":"2027-01-01","note":"从大语言模型与零阶优化的研究读起，再看作者在 NeurIPS 的工作。"},
      {"url":"https://kevin-qaq.github.io/","title":"Wei Xie","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"从 RTKLIB 裁剪版读起，了解作者在卫星定位与算法可视化上的动手记录。","evidence":"https://github.com/Kevin-QAQ"},
      {"url":"https://epsilonzyj.github.io/","title":"Yujie Zhou","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"图机器学习与 iOS 开发并行的个人站，还能翻到作者整理的华科学习资料。"},
      {"url":"https://zc2023.github.io/","title":"Cheng Zhang","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"按项目看三维视觉与具身智能的研究，论文和代码入口都在首页。","keywords":"张诚"}
    ]
  },
  {
    "id":"buaa","name":"北京航空航天大学","aliases":"北航 BUAA Beihang University","city":"北京",
    "sites":[
      {"url":"https://pzhwuhu.github.io/","title":"pzhwuhu 的博客","topic":"编程技术","lang":"中文","checked":"2027-01-01","note":"从机器学习、数据库与计算机视觉的学习笔记读起，另有自制的 Typora 主题。","evidence":"https://github.com/pzhwuhu"},
      {"url":"https://rookie-zgy1513.github.io/","title":"RooKie_Z","topic":"编程技术","lang":"中文","checked":"2027-01-01","note":"从 C 到 RISC-V 的编译器实现读起，再看作者在系统能力大赛的参赛记录。"},
      {"url":"https://matrix53.github.io/","title":"Matrix53 的博客","topic":"编程技术","lang":"中文","checked":"2027-01-01","note":"从 Andrew Ng 机器学习课程笔记读起，再看并行程序设计实验与在线评测前端。","evidence":"https://github.com/Matrix53"},
      {"url":"https://shuyuanwen.github.io/","title":"Shuyuan Wen","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"从目标检测、目标跟踪与视觉测量的研究读起，论文与代码入口都在首页。","keywords":"温书远"}
    ]
  },
  {
    "id":"uestc","name":"电子科技大学","aliases":"成电 UESTC University of Electronic Science and Technology of China","city":"成都",
    "sites":[
      {"url":"https://syxb2.github.io/","title":"syxb2 的博客","topic":"独立博客","lang":"中文","checked":"2027-01-01","note":"按时间翻技术与人文随笔，从强化学习在大模型中的应用读到 UART 的 Verilog 设计。","evidence":"https://github.com/syxb2"},
      {"url":"https://ztxtech.github.io/","title":"Tianxiang Zhan","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"从时间序列预测与证据理论的研究读起，再看作者维护的零依赖实验管理库。"},
      {"url":"https://cf020031308.github.io/","title":"Roy 的知识库","topic":"科学教育","lang":"中文","checked":"2027-01-01","note":"知识卡片、学术阅读笔记与译文分区整理，适合按主题跳读。"},
      {"url":"https://fap8235.github.io/","title":"剑封余华","topic":"编程技术","lang":"中文","checked":"2027-01-01","note":"从游戏客户端开发的技术笔记读起，能看到仿战神战斗系统的实现过程。","evidence":"https://github.com/FaP8235"}
    ]
  },
  {
    "id":"seu","name":"东南大学","aliases":"东大 SEU Southeast University","city":"南京",
    "sites":[
      {"url":"https://dmmm1997.github.io/","title":"Ming Dai","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"从视觉定位与指代分割的研究读起，再看作者开源的无人机自定位代码。","keywords":"戴铭"},
      {"url":"https://colorfulandcjy0806.github.io/","title":"Chen Junyang","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"多模态感知与强化学习蒸馏的研究主页，还能找到作者维护的论文追踪工具。","keywords":"陈骏扬"},
      {"url":"https://ljj-007.github.io/","title":"Jiajun Liu","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"大语言模型知识蒸馏与知识图谱的研究主页，论文与代码对应清晰。"},
      {"url":"https://qingweiji.github.io/","title":"Qingwei Ji","topic":"科学教育","lang":"中文","checked":"2027-01-01","note":"按论文与代码的中文笔记整理，适合想了解端侧投机解码的读者。","keywords":"纪清玮"}
    ]
  },
  {
    "id":"whu","name":"武汉大学","aliases":"武大 WHU Wuhan University","city":"武汉",
    "sites":[
      {"url":"https://house-yuyu.github.io/","title":"Xu Zhang","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"从一体化图像复原与生成式强化学习的研究读起，还能翻到作者整理的论文合集。","keywords":"张旭"},
      {"url":"https://qianmingduowan.github.io/","title":"Ming Qian","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"三维视觉方向的个人主页，从卫星与地面图像对的密度学习读起。","keywords":"钱铭"},
      {"url":"https://dreammr.github.io/","title":"Bill Wang","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"从多模态大模型的图像感知与空间推理读起，再看高分辨率感知与 AIGC 检测的代码。","keywords":"王文斌"},
      {"url":"https://beibeihk.github.io/myblog/","title":"黄坤的空间","topic":"人文阅读","lang":"中文","checked":"2027-01-01","note":"财政学博士生的博客，计量经济学与因果推断的长文之外还记书、城市与生活。","evidence":"https://github.com/beibeihk"}
    ]
  },
  {
    "id":"sysu","name":"中山大学","aliases":"中大 SYSU Sun Yat-sen University","city":"广州",
    "sites":[
      {"url":"https://shuo-young.github.io/","title":"Shuo Yang","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"从智能合约与软件系统的安全分析读起，再看作者在智能体安全上的研究。","keywords":"杨硕"},
      {"url":"https://narcissusex.github.io/","title":"Zixuan Chen","topic":"个人主页","lang":"英文","checked":"2027-01-01","note":"三维与四维世界模型的研究主页，从重建、理解到仿真按论文分区。","keywords":"陈子轩"},
      {"url":"https://tsuidison.github.io/","title":"Dison Tsui","topic":"编程技术","lang":"中文","checked":"2027-01-01","note":"数值分析作业与自动驾驶环境的实验记录放在一起，适合按仓库顺序翻。"},
      {"url":"https://yuzhuzhi.github.io/","title":"御伫之的博客","topic":"独立博客","lang":"中文","checked":"2027-01-01","note":"课程笔记、科普文章与代码小玩具混排，还能在首页看到作者的自我介绍。"}
    ]
  },
  {
    "id":"scu","name":"四川大学","aliases":"川大 SCU Sichuan University","city":"成都",
    "sites":[
      {"url":"https://www.jiechen.site/","title":"Jie Chen, Sichuan University","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"川大计算机学院陈杰的主页，从教学课程、科研项目和论文列表了解他的研究工作。","keywords":"陈杰 四川大学"},
      {"url":"https://blog.lfwqsp.cfd/","title":"LFWQSP2641's Blogs","topic":"独立博客","lang":"中文","checked":"2027-01-02","note":"从四川大学华西校区 IPv6 网络排障读起，再翻 NanoPi 软路由与服务器折腾笔记。"},
      {"url":"https://yqhuang2912.github.io/","title":"Yongqiang Huang","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"川大网安学院博士生黄永强的学术主页，介绍教育经历、工业界履历与论文成果。","keywords":"黄永强"},
      {"url":"https://jianghaiscu.github.io/","title":"Hai Jiang's homepage, SCU","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"空天科学与工程学院博士生江海的主页，按导航查看简历、论文与获奖记录。","keywords":"江海"}
    ]
  },
  {
    "id":"nku","name":"南开大学","aliases":"南开 NKU Nankai University","city":"天津",
    "sites":[
      {"url":"https://yun-liu.github.io/","title":"Yun Liu","topic":"个人主页","lang":"英文","checked":"2027-01-02","note":"南开计算机学院刘云教授的个人主页，介绍计算机视觉研究方向与代表论文。","keywords":"刘云"},
      {"url":"https://csjunxu.github.io/","title":"XU JUN","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"南开统计与数据科学学院徐君副教授主页，附论文、代码数据入口与最新录用动态。","keywords":"徐君"},
      {"url":"https://mmcheng.net/xliu/","title":"Xialei Liu 刘夏雷 – 程明明个人主页","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"南开大学刘夏雷教授的研究页面，可切换查看论文、演示、教学与科研写作建议。","keywords":"刘夏雷"},
      {"url":"https://houqb.github.io/","title":"Qibin’s Homepage - HVision @ Nankai","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"南开 HVision 实验室侯淇彬副教授主页，集中展示团队、论文与课程信息。","keywords":"侯淇彬"}
    ]
  },
  {
    "id":"tju","name":"天津大学","aliases":"天大 TJU Tianjin University","city":"天津",
    "sites":[
      {"url":"https://xgdsmileboy.github.io/","title":"Jiajun JIANG's Homepage","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"天大智算学部姜佳君副教授主页，介绍软件分析、程序调试与代码生成研究。","keywords":"姜佳君"},
      {"url":"https://qingyangzhang.github.io/","title":"Qingyang Zhang | 张庆阳","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"天大计算机博士生张庆阳的主页，聚焦智能体强化学习、蒸馏与合成数据研究。","keywords":"张庆阳"},
      {"url":"https://a171232886.github.io/","title":"小王同学","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"按分类翻 23 种设计模式、frp 内网穿透和 WSL2 与 Docker 的实践笔记。","evidence":"https://github.com/a171232886"},
      {"url":"https://benchbeach.github.io/","title":"Junjie Chen","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"天大软件工程团队陈俊洁的主页，涵盖软件测试、深度学习与程序分析研究。","keywords":"陈俊洁"}
    ]
  },
  {
    "id":"bnu","name":"北京师范大学","aliases":"北师大 BNU Beijing Normal University","city":"北京",
    "sites":[
      {"url":"https://psych-zhangguangyao.github.io/","title":"Website of Zhang Guangyao - Zhang Guangyao","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"北师大心理学与认知神经科学博士后张光耀的学术主页，汇总论文、会议报告与简历。","keywords":"张光耀"},
      {"url":"https://georgedu.github.io/","title":"Guoguang Du (杜国光)","topic":"个人主页","lang":"英文","checked":"2027-01-02","note":"北师大计算机博士杜国光的个人主页，介绍三维视觉工程实践与学术背景。","keywords":"杜国光"},
      {"url":"https://lijian.ac.cn/","title":"Jian Li","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"北师大人工智能学院李健副教授主页，提供中英文简介与视觉媒体计算研究论文。","keywords":"李健"},
      {"url":"https://kumarino.com/","title":"Coumarin","topic":"独立博客","lang":"中文","checked":"2027-01-02","note":"北师大数科院同学的独立博客，记录校外访问教程、技术折腾与学习日常。"}
    ]
  },
  {
    "id":"tongji","name":"同济大学","aliases":"同济 Tongji University","city":"上海",
    "sites":[
      {"url":"https://crystalsixone.github.io/","title":"Liuyi Wang | Embodied AI Researcher - Homepage","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"同济大学具身智能研究者主页，重点介绍视觉语言导航、因果推理与机器人项目。"},
      {"url":"https://www.cs-shengxiang.cn/","title":"Sheng Xiang","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"同济计算机学院向声研究员的主页，展示图学习研究、论文发表与学生指导信息。","keywords":"向声"},
      {"url":"https://satyrswang.github.io/","title":"satyrswang","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"按算法、深度学习论文笔记和随笔分类阅读，首页可直接跳转到归档与友链。","evidence":"https://github.com/satyrswang"},
      {"url":"https://vvsxmja.dev/","title":"VVsxmja's Blog | VVsxmja's Blog","topic":"独立博客","lang":"中文","checked":"2027-01-02","note":"写给开发者的技术博客，从 Docusaurus 接入 Giscus 评论读到 Netdata 系统监控。","evidence":"https://github.com/VVsxmja"}
    ]
  },
  {
    "id":"xmu","name":"厦门大学","aliases":"厦大 XMU Xiamen University","city":"厦门",
    "sites":[
      {"url":"https://edisonleeeee.github.io/","title":"Jintang Li's Homepage","topic":"编程技术","lang":"英文","checked":"2027-01-02","note":"厦大人工智能研究院助理教授李金膛主页，介绍图神经网络与 PyG 开源生态工作。","keywords":"李金膛"},
      {"url":"https://hujiecpp.github.io/","title":"Jie Hu (胡杰) - Homepage","topic":"个人主页","lang":"英文","checked":"2027-01-02","note":"厦大 MAC Lab 胡杰副教授主页，聚焦高效多模态模型与物理智能感知研究。","keywords":"胡杰"},
      {"url":"https://jasonyanglu.github.io/","title":"Yang Lu (卢杨)","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"厦大计算机系卢杨副教授主页，涵盖论文成果、课程教学与联系方式。","keywords":"卢杨"},
      {"url":"https://shutterzor.cn/","title":"About me - Shutter Zor","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"厦大管理学院会计系博士生左祥太的博客，主攻 Stata 与 Python 开源方法分享。","keywords":"左祥太"}
    ]
  },
  {
    "id":"sdu","name":"山东大学","aliases":"山大 SDU Shandong University","city":"济南",
    "sites":[
      {"url":"https://xll0328.github.io/","title":"Songning Lai（赖颂宁） - Homepage","topic":"编程技术","lang":"英文","checked":"2027-01-02","note":"可信 AI 与量化研究工程师赖颂宁的桌面式个人主页，汇总研究档案与论文项目。","keywords":"赖颂宁"},
      {"url":"https://rmcong.github.io/","title":"Runmin Cong","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"山大控制学院丛润民教授主页，介绍多模态感知课题组、AI 课程与代表论文。","keywords":"丛润民"},
      {"url":"https://chuanting.github.io/","title":"Chuanting Zhang · Shandong University","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"山大智能通信技术研究所张传亭副教授主页，关注无线流量预测与 AI 网络。","keywords":"张传亭"},
      {"url":"https://xiaowuga.github.io/","title":"Jing-En Jiang - Homepage","topic":"设计创作","lang":"英文","checked":"2027-01-02","note":"山大计算机博士生江敬恩的主页，研究三维生成与面向 CAD 设计的 AI 智能体。","keywords":"江敬恩"}
    ]
  },
  {
    "id":"csu","name":"中南大学","aliases":"中南 CSU Central South University","city":"长沙",
    "sites":[
      {"url":"https://baiyeweiguang.github.io/","title":"Chengfu Zou's homepage","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"本科毕业于中南大学人工智能专业的邹承甫主页，展示生成模型、Agent 与竞赛经历。","keywords":"邹承甫"},
      {"url":"https://tanhanjay.github.io/","title":"滕浩钧 Haojun Teng","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"中南大学计算机博士滕浩钧的主页，整理群智感知、边缘计算与强化学习论文。","keywords":"滕浩钧"},
      {"url":"https://yaohui-huang.github.io/","title":"Yaohui Huang's Homepage","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"中南大学自动化学院博士生黄耀辉的学术主页，记录研究进展、论文与项目。","keywords":"黄耀辉"},
      {"url":"https://robking9.github.io/","title":"RobKing Blog","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"从 Hugo 建站和 MiniKube 搭建 K8s 环境读起，另有 Mac 使用技巧整理。","evidence":"https://github.com/RobKing9"}
    ]
  },
  {
    "id":"jlu","name":"吉林大学","aliases":"吉大 JLU Jilin University","city":"长春",
    "sites":[
      {"url":"https://bywlzts.github.io/","title":"Tongshun Zhang - Homepage","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"吉大计算机博士张同顺的学术主页，聚焦底层视觉与低光照图像增强研究。","keywords":"张同顺"},
      {"url":"https://lus-jlu.github.io/","title":"Lü Shuai, 吕帅","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"吉大计算机学院吕帅教授主页，详列教学科研与吉大 XCPC 集训队指导资料。","keywords":"吕帅"},
      {"url":"https://huangyrcn.github.io/","title":"Ray's Blog","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"聚焦机器学习与自然语言处理论文精读，首页可按标签浏览持续微调等专题。","evidence":"https://github.com/huangyrcn"}
    ]
  },
  {
    "id":"dlut","name":"大连理工大学","aliases":"大工 大连理工 DLUT Dalian University of Technology","city":"大连",
    "sites":[
      {"url":"https://sanshui.findn.cn/","title":"三水のBlog - Sanshui的博客","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"从 Linux 服务器安全排查实战读起，还可按分类浏览运维笔记与个人相册。","evidence":"https://github.com/jackhanyuan"},
      {"url":"https://qingzhou-yanghy.github.io/","title":"Huanyu Yang","topic":"编程技术","lang":"中文、英文","checked":"2027-01-02","note":"围绕大模型智能体与强化学习基础设施写的双语工程笔记，含 LoRA 与分布式排障。","evidence":"https://github.com/QingZhou-YangHY"},
      {"url":"https://bye-lemon.github.io/","title":"Li Yingping's Studio","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"大工研究生李英平的博客，既有校园网与内网穿透方案，也有操作系统复习纲要。","keywords":"李英平"},
      {"url":"https://devilmaycry812839668.github.io/","title":"郭军 · Jun Guo | 学术主页","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"曾在大连理工软件学院攻读博士的郭军学术主页，展示强化学习与智能决策论文。","keywords":"郭军"}
    ]
  },
  {
    "id":"nwpu","name":"西北工业大学","aliases":"西工大 NWPU Northwestern Polytechnical University","city":"西安",
    "sites":[
      {"url":"https://ideal-ljl.github.io/","title":"Junli Liu","topic":"个人主页","lang":"英文","checked":"2027-01-02","note":"西工大博士生刘俊利的主页，关注具身智能导航、指令理解与预测世界模型。","keywords":"刘俊利"},
      {"url":"https://lonl.github.io/","title":"Pengcheng Han - Northwestern Polytechnical University","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"西工大模式识别与智能系统博士韩鹏程主页，涵盖三维分析、无人机与 SLAM 研究。","keywords":"韩鹏程"},
      {"url":"https://qingchen-bi.github.io/","title":"Qingchen Bi","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"本科毕业于西工大的毕清晨主页，介绍多机器人自主探索与控制研究经历。","keywords":"毕清晨"},
      {"url":"https://zhangxy0517.github.io/","title":"About me - Xiyu Zhang / Personal Homepage","topic":"设计创作","lang":"英文","checked":"2027-01-02","note":"西工大计算机学院博士生张西雨主页，聚焦三维特征匹配与点云配准研究。","keywords":"张西雨"}
    ]
  },
  {
    "id":"bit","name":"北京理工大学","aliases":"北理 北理工 BIT Beijing Institute of Technology","city":"北京",
    "sites":[
      {"url":"https://leoking99-bit.github.io/","title":"What is now proved was once only imagined. - Kai Liu’s Homepage","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"北理工博士刘凯的个人主页，集成了视频、项目、代码、博客与发表论文入口。","keywords":"刘凯"},
      {"url":"https://maydaytyh.github.io/","title":"Yuhang Tian | LLM Post-training, Verifiable Rewards & Self-Evolving Agents","topic":"编程技术","lang":"英文、中文","checked":"2027-01-02","note":"北理工计算机博士生田宇航的主页，主攻大模型后训练、可验证强化学习与自进化智能体。","keywords":"田宇航"},
      {"url":"https://bit-dyn.github.io/","title":"Yinan Deng - Homepage","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"北理工博士生邓一楠的学术主页，介绍三维视觉与机器人方向的研究成果。","keywords":"邓一楠"}
    ]
  },
  {
    "id":"ecnu","name":"华东师范大学","aliases":"华东师大 华师大 ECNU East China Normal University","city":"上海",
    "sites":[
      {"url":"https://chenhaomingbob.github.io/","title":"chenhaoming's Studio","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"刷题与算法学习笔记博客，从动态规划到经典 LeetCode 题解均有图文拆解。","evidence":"https://github.com/chenhaomingbob"},
      {"url":"https://butyuhao.github.io/","title":"butyuhao","topic":"独立博客","lang":"中文","checked":"2027-01-02","note":"记录 CMake 基础与神经网络反向传播推导的技术小站，另有书影音清单。","evidence":"https://github.com/butyuhao"},
      {"url":"https://kreattang.github.io/","title":"Wenbing Tang (唐文兵) | Homepage","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"华东师大校友唐文兵的学术主页，研究协同运动控制、鲁棒决策与安全测试。","keywords":"唐文兵"},
      {"url":"https://songzijiang.github.io/","title":"Zijiang Song — Personal Homepage","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"华东师大宋子江的个人主页，探索深度学习在地球系统科学与气象降尺度中的应用。","keywords":"宋子江"}
    ]
  },
  {
    "id":"ruc","name":"中国人民大学","aliases":"人大 RUC Renmin University of China","city":"北京",
    "sites":[
      {"url":"https://tangjiakai.github.io/","title":"Jiakai Tang · 唐嘉凯","topic":"编程技术","lang":"英文","checked":"2027-01-02","note":"人大高瓴人工智能学院博士生唐嘉凯主页，研究推荐系统、大模型与个性化智能体。","keywords":"唐嘉凯"},
      {"url":"https://paitesanshi.github.io/","title":"Lei Wang's Homepage - Homepage","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"人大高瓴 AI 学院博士生王雷的主页，展示推荐系统与大模型智能体研究论文。","keywords":"王雷"},
      {"url":"https://ctiely.github.io/","title":"欢迎来到神秘国度","topic":"科学教育","lang":"中文","checked":"2027-01-02","note":"从强化学习简介、价值方法到策略梯度的系列中文入门笔记。","evidence":"https://github.com/Ctiely"},
      {"url":"https://chen-gx.github.io/","title":"Guoxin Chen (陈国鑫) - Homepage","topic":"编程技术","lang":"英文","checked":"2027-01-02","note":"人大高瓴 AI 学院博士生陈国鑫主页，关注大模型后训练、强化学习与代码智能体。","keywords":"陈国鑫"}
    ]
  },
  {
    "id":"scut","name":"华南理工大学","aliases":"华工 华南理工 SCUT South China University of Technology","city":"广州",
    "sites":[
      {"url":"https://xiangzheng2002.github.io/","title":"Xiang Zheng · Machine Learning Engineer","topic":"编程技术","lang":"英文","checked":"2027-01-02","note":"本科毕业于华南理工的郑想主页，聚焦扩散模型、科学机器学习与模型推理规划。","keywords":"郑想"},
      {"url":"https://zzzhang-jx.github.io/","title":"Jiaxin Zhang","topic":"科学教育","lang":"英文","checked":"2027-01-02","note":"华南理工本硕博毕业的张家鑫主页，展示文档图像理解与模式识别相关论文。","keywords":"张家鑫"},
      {"url":"https://1037827920.github.io/","title":"凌云行者的博客","topic":"编程技术","lang":"中文","checked":"2027-01-02","note":"偏重 Linux 内核调试、ext4 文件系统与 Docker、Git 工具链的中文技术博客。","evidence":"https://github.com/1037827920"},
      {"url":"https://jbo-wang.github.io/","title":"Jingbo Wang · Robotics","topic":"硬件工程","lang":"英文","checked":"2027-01-02","note":"华南理工本科生王镜博的机器人主页，展示科研项目、实习经历与工程探索。","keywords":"王镜博"}
    ]
  }
]