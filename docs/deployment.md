# Linux 单机部署与运维

适合一台受管理员控制的 Debian 主机。应用仅监听回环，Caddy 提供 HTTPS。安装脚本默认只绑定指定的私有 IPv4 地址，不开放公网、不修改防火墙或发行版自带的 Node。支持 ARM64 和 x86-64，使用 systemd 以及本机 SQLite，单实例运行。

## 1. 准备发布包

在开发机运行以下命令。浏览器测试可使用安装好的 Chrome，设置 `WEBSHOW_BROWSER_CHANNEL=chrome`，或者安装 Playwright Chromium。

```sh
npm ci
npm run build
npm test
npm run release
```

输出目录为 `.release/`。文件名中的 16 位版本号来自发布文件的内容清单。使用 `webshow-<版本>.tar.gz` 及同名 `.sha256`。打包脚本逐项选择运行代码和系统服务文件，不复制工作目录、演示数据库、私有配置、SSH 文件或浏览器。Linux 上无需安装 npm、Playwright 或桌面环境。

另外准备与主机架构对应的两个原始压缩包。采用仓库中的 [SHA-256 清单](../deploy/runtime.sha256)，请勿在校验失败时直接替换清单。

| 目标 | Node.js | Caddy |
| --- | --- | --- |
| ARM64 | [node-v24.24.0-linux-arm64.tar.xz](https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-arm64.tar.xz) | [caddy_2.11.9_linux_arm64.tar.gz](https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_linux_arm64.tar.gz) |
| x86-64 | [node-v24.24.0-linux-x64.tar.xz](https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-x64.tar.xz) | [caddy_2.11.9_linux_amd64.tar.gz](https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_linux_amd64.tar.gz) |

版本更新应核对 [Node 发布清单](https://nodejs.org/dist/v24.24.0/SHASUMS256.txt) 和 [Caddy 上游发行记录](https://github.com/caddyserver/caddy/releases/tag/v2.11.9)，变更安装脚本和校验值，并重跑验收。

### 生成或使用完整离线包

开发机也可以把应用、两个对应架构的原始运行时、连接助手与运维文档打进一个归档。先运行 `npm run release`，把打印的版本号和运行时所在目录填入下方命令。每次只需选择目标架构。脚本会核对版本清单、检查运行时的 SHA-256，再解包逐文件核对。

```sh
npm run bundle -- 版本号 arm64 运行时目录
npm run bundle -- 版本号 amd64 运行时目录
```

使用完整包时，无需单独下载应用包或两个运行时。将 `.release/webshow-版本号-linux-架构.tar` 和同名 `.sha256` 放在目标主机的受控目录，核对来源和哈希后执行以下命令。主机依赖同下一节。完整包直接提供已展开的 `deploy/`、`live/` 和 `runtime/` 目录。

```bash
set -e
version=替换为版本号
arch=arm64  # x86-64 主机改为 amd64
ip=替换为主机内网IPv4
kit="webshow-$version-linux-$arch"
sha256sum -c "$kit.tar.sha256"
test ! -e "$kit"
tar -xf "$kit.tar"
cd "$kit"
sha256sum --check --quiet BUNDLE.sha256
sudo bash deploy/install.sh "$PWD/runtime" "$ip"
```

若本机依靠管理电脑中继，在首次安装命令末尾追加 `--relay`。安装后直接跳到下一节的状态检查和初始化管理员步骤。离线包不含业务库和旧机配置，迁移数据请另做备份与恢复。

## 2. 私网安装

主机需要 `bash`、`systemd`、`iproute2`、`tar`、`xz-utils`、`curl`、`coreutils`、`util-linux`、`passwd` 和有效的 CA 证书。先确认系统时间准确、选定的内网地址稳定、4310 和 8443 空闲。只以 root 执行可信构建产物，先通过可信通道比对归档哈希。使用单独的应用包时，把应用包、校验文件和对应架构的两个运行时放进**仅运维人员可写**的目录。

```bash
# 在包含全部四个文件的目录下操作，版本号和地址按本机替换
set -e
version=填入发布版本
ip=填入主机内网IPv4
runtime=$(pwd)
sha256sum -c "webshow-$version.tar.gz.sha256"
mkdir "webshow-$version"
tar -xzf "webshow-$version.tar.gz" -C "webshow-$version"
cd "webshow-$version"
sudo bash deploy/install.sh "$runtime" "$ip"
```

最后一行可追加 `--relay`，仅适用于需要通过管理电脑检查外站的隔离主机。安装会创建服务账号、初始化新库、启用应用和代理自启动、启用每日备份、校验 HTTPS 就绪状态并执行首次备份。重复安装保留已有配置和数据。升级会先生成备份。既有配置不会因再次传递参数而改变。

| 路径 | 内容 |
| --- | --- |
| `/opt/webshow/releases/<版本>` | 只读应用、独立运行时、服务和代理模板 |
| `/opt/webshow/current` | 当前运行版本的符号链接 |
| `/etc/webshow/server.env` | systemd 读取的应用配置 |
| `/etc/webshow/Caddyfile` | 代理入口，私网默认只绑定指定 IP 的 8443 |
| `/var/lib/webshow/webshow.sqlite` | 真实业务库，不能与演示库混用 |
| `/var/lib/webshow-edge` | 独立的 TLS 状态和密钥。不要对外复制私钥 |
| `/var/backups/webshow` | 本机数据库备份，含敏感数据，限制访问 |
| `/usr/local/sbin/webshow-admin` | 通过应用专用账号执行维护命令 |

私网使用 Caddy 的内部证书。管理方可经 SSH 验证公有根证书，再仅为指定连接提供信任。避免关闭浏览器证书检查。也可使用下节的 SSH 转发。

```bash
root=/var/lib/webshow-edge/data/caddy/pki/authorities/local/root.crt
sudo curl --noproxy '*' --cacert "$root" -fsS "https://$ip:8443/readyz"
sudo webshow-admin status
sudo webshow-admin verify
sudo webshow-admin bootstrap
```

`bootstrap` 只在没有有效管理员时签发 30 分钟有效的管理员邀请码，重发会替代上次未用的管理员邀请码。请在私有终端执行，不要把输出发到聊天、公共日志或仓库。首次注册后用管理页面或 `sudo webshow-admin invite` 邀请普通会员。

## 3. 访问和巡检

在可信的管理电脑上用已核验主机指纹的 SSH 密钥连接。选择下面一种前台命令，入口为 `http://127.0.0.1:4310/`。转发只绑定回环地址，跨机器部分经过 SSH，关闭命令窗口即断开。服务升级后需要重新连接。如果同一台电脑正在运行开发版，请先处理端口冲突。

```sh
# 常规内网，主机直接巡检或关闭巡检
node scripts/connect.mjs user@host tunnel

# 隔离主机并已配置 relay，转发同时处理受限检查
node scripts/connect.mjs user@host connect
```

可用 `WEBSHOW_SSH_KEY` 指定密钥文件路径。SSH 使用批处理和严格主机指纹校验，未授权主机不会自动信任。`connect` 和服务器维护指令依赖运维账号已有的相应非交互 sudo 权限，`tunnel` 无需 sudo。不要为此给普通访客开放 SSH 或通用 sudo。

`node scripts/connect.mjs user@host status` 会检查应用、代理、定时器、数据库完整性、时钟偏差和调度心跳。输出重定向时使用 JSON。此检查不替代 TLS 和浏览器验收。转发入口使用浏览器本机 Cookie，只在可信管理电脑使用。浏览器的 Cookie 不按端口隔离，避免同一浏览器同时访问其他不可信的本机服务。独立访客应通过已建立信任的 HTTPS 入口访问。

`WEBSHOW_EXTERNAL` 的取值决定如何检查外站。修改 `server.env` 后执行 `sudo systemctl restart webshow`，再重新连接。

- `off` 适合封闭环境，外站由人工核验，不能验证真实目录。
- `relay` 适合没有默认网关的主机。仅在管理电脑运行连接助手时工作。通过 Unix 套接字与 SSH 传递受审入口、页面核对文字或验证文件任务。连接中断不会把工作进程错误计为网站故障。服务端保留结果和文字摘要，不保存抓取的原始正文。
- `on` 适合具备独立外网出口和受控 DNS 的主机。每个检查由短时子进程完成，仅对人工已收录的地址运行。公网部署应另设出口访问控制，不要只依赖应用代码。Node 权限和堆限制不能代替操作系统网络隔离。

安装机上可执行 `sudo webshow-admin access 用户名 reviewer` 授予审核权，其他操作为 `member`、`admin`、`disable`、`enable` 和 `signout`。只有服务器能授予管理员。变更会使该用户旧会话、未使用邀请和发布凭据失效。管理员恢复码丢失时，可从服务器确认另一个可信会员身份并升为管理员后处理原账号。

## 4. 日常运维

```sh
systemctl is-active webshow webshow-edge webshow-backup.timer
systemctl list-timers webshow-backup.timer
sudo journalctl -u webshow -u webshow-edge -u webshow-backup -n 80 --no-pager
sudo webshow-admin status
sudo webshow-admin verify
sudo systemctl start webshow-backup.service
```

`/healthz` 检查进程和数据库是否响应。`/readyz` 额外检查服务是否正在关闭、调度心跳是否超过 150 秒以及本机时间是否明显回退。两个接口均不提供详细业务数据。独立运维监控还应观察 TLS 到期、最近备份、可用存储、任务错误和人工复核积压。主机未启用 memory cgroup 时，systemd 的 MemoryMax 不能作为实际内存上限，运行时的堆设置也不等于整个进程的内存上限。

开发机可执行 `npm run smoke -- http://127.0.0.1:4310` 或传入可信的正式 HTTPS 入口。该命令使用浏览器实际检查五个自制作品，不注册账号、不向外站发送第三方请求。

时间异常时先核对 `date -Iseconds`、`timedatectl status` 与可信时钟。应用发现相对最近维护记录回退超过两分钟会返回 503，并阻止错误时间下的发码和备份轮换。连接助手也会检查电脑与主机的时差。隔离设备可从时钟准确的管理机显式运行 `node scripts/connect.mjs user@host time` 进行一次性校时，再检查就绪状态。长期无人值守应使用可用的 RTC 或可信授时。

## 5. 备份和恢复

`webshow-backup.timer` 每天按服务器本地时间约 03:35 触发，允许 5 分钟随机延迟。备份通过 SQLite 在线快照生成，做完整性和外键校验，定时任务保留最近 14 天的同格式备份。不要复制运行中的数据库主文件代替备份。建议另做跨设备、加密的异机保管，不要将数据库加入 Git。

在管理机上可运行 `node scripts/connect.mjs user@host backup`，从服务器新建快照，下载到本机项目 `.webshow-live/backups/`，核对两侧 SHA-256 和数据库完整性。异机副本不会自动过期，需由管理员管理保留期限和访问权限。

恢复演练只写新目录，不覆盖运行库。下例中备份文件名必须替换，目标目录每次使用新名称。

```bash
backup=/var/backups/webshow/替换成实际文件名.sqlite
target=/var/lib/webshow/restore-$(date +%Y%m%d-%H%M%S)
sudo webshow-admin verify "$backup"
sudo webshow-admin restore "$backup" "$target"
sudo webshow-admin verify "$target/webshow.sqlite"
```

**切换运行库仅限明确要恢复时执行。** 先停接入，保留当前快照和配置，停止备份定时器及运行中的备份服务，再停应用。将数据库及可能存在的 WAL、SHM 作为同一套文件保留在原目录。把新目录中的已验证数据库作为新运行库，保持 `webshow:webshow` 所有权和 `0600` 权限。标准部署可这样切换，`target` 必须来自上一步的同一终端。

```bash
set -e
sudo webshow-admin verify "$target/webshow.sqlite"
sudo systemctl stop webshow-edge webshow-backup.timer webshow-backup.service webshow
old=/var/lib/webshow/before-restore-$(date +%Y%m%d-%H%M%S)
sudo install -d -m 700 -o webshow -g webshow "$old"
for file in webshow.sqlite webshow.sqlite-wal webshow.sqlite-shm; do
  if sudo test -f "/var/lib/webshow/$file"; then
    sudo mv -- "/var/lib/webshow/$file" "$old/"
  fi
done
sudo install -o webshow -g webshow -m 600 "$target/webshow.sqlite" /var/lib/webshow/webshow.sqlite
sudo webshow-admin verify
sudo systemctl start webshow webshow-edge webshow-backup.timer
```

恢复会废止快照中的会话、邀请码、目录证明和发布凭据。用户密码、恢复码、角色和内容会回到备份时刻。**恢复后重新核对停用用户、权限变更、已注销账号和下架记录**，再恢复对外访问。若需退回，先停服务，将新库单独保留，再整体放回 `old` 中原来的数据库文件。备份不包含主机系统配置、域名、TLS 私钥或 SSH 密钥。

## 6. 升级、回退和正式开放前的核对

保留上一版本的发布包和两个原始运行时，在新目录解包并重复安装步骤。安装器先校验文件、生成备份、切换版本，再通过 HTTPS 探测。激活阶段失败会尝试切回上个可执行版本。首次安装没有旧版可退。当前应用只接受同一数据库版本，软件回退不会自动还原数据。若新版改变数据库结构，需要额外的迁移与回退演练。

正式对公网开放是独立的运维决定，本仓库没有自动发布动作。

1. 使用与私有项目、内部数据分离的受维护主机。核对域名、运营主体、正式联系方式、服务区域、内容许可和适用要求，配置时间同步、受限网络出口、异机备份和故障通知。
2. 在测试环境把 [公开入口模板](../deploy/Caddyfile.public) 中的 `__DOMAIN__` 替换为正式域名。将 `WEBSHOW_LIVE_ORIGIN` 改成对应的 `https://域名`，去掉 `WEBSHOW_TUNNEL_PORT`，核对 `WEBSHOW_CONTACT` 与 `WEBSHOW_FOOTER`（填写如 `京ICP备2027000001号-1` 时，页脚会自动将其渲染为指向工信部备案查询系统 `https://beian.miit.gov.cn/` 的规范链接）。仅向用户提供 HTTPS 代理，保持应用在回环监听。不要把私网内部 CA 当作公网证书。
3. 确认 DNS 和证书签发条件后，由运营者按目标环境安排接入。验证反向代理转发的来源地址和协议，按实际容量配置入口限流。不要直接公开演示服务、数据库、备份或 SSH 管理端。
4. 独立验证账号、权限分离、举报处理、真实作者认领、移动真机、异常站点处置、恢复与回退。先邀请小范围读者并核对审核人员值守能力。单机服务使用进程内限流和单个 SQLite 写入端，未按多实例高可用设计。
