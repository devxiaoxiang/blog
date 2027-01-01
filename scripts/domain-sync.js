/**
 * 域名自动同步钩子
 * ------------------------------------------------------------
 * 从博客根目录的「域名配置.txt」读取三个域名，在每次 hexo 生成前
 * 自动同步到所有用到域名的位置。以后换域名只改那个 TXT 即可。
 *
 * 同步目标：
 *   _config.yml                       url
 *   source/CNAME                      主站域名
 *   _config.butterfly.yml             评论 serverURL + 邮件图标 mailto
 *   source/about/index.md             联系邮箱
 *   source/_posts/markdown.md         两处 [blog] 示例链接
 *   source/_posts/comment-system-dev.md  配置示例 serverURL
 * ------------------------------------------------------------
 */
'use strict';

const fs = require('fs');
const path = require('path');

const BLOG_ROOT = path.resolve(__dirname, '..');
const CONF_FILE = path.join(BLOG_ROOT, '域名配置.txt');

// 从 TXT 解析 key=value（忽略注释、空行、==== 分隔线）
function readDomains() {
  const text = fs.readFileSync(CONF_FILE, 'utf8');
  const kv = {};
  text.split(/\r?\n/).forEach(function (line) {
    const s = line.trim();
    if (!s || s.startsWith('#') || s.startsWith('=') || s.indexOf('=') < 0) return;
    const i = s.indexOf('=');
    const key = s.slice(0, i).trim();
    const val = s.slice(i + 1).trim();
    if (key === '主站' || key === '评论' || key === '邮箱') kv[key] = val;
  });
  if (!kv['主站'] || !kv['评论'] || !kv['邮箱']) {
    throw new Error('域名配置.txt 缺少 主站/评论/邮箱 中的某一项');
  }
  return {
    main: kv['主站'].replace(/^https?:\/\//i, '').replace(/\/$/, ''),
    comment: kv['评论'].replace(/^https?:\/\//i, '').replace(/\/$/, ''),
    email: kv['邮箱'].replace(/^mailto:/i, '')
  };
}

// 读取文件，仅在内容变化时写回（避免无谓的 mtime 变动）
function writeIfChanged(file, transform) {
  let before = '';
  try { before = fs.readFileSync(file, 'utf8'); } catch (e) { return false; }
  const after = transform(before);
  if (after !== before) {
    fs.writeFileSync(file, after, 'utf8');
    return true;
  }
  return false;
}

function syncDomains(log) {
  let d;
  try {
    d = readDomains();
  } catch (e) {
    log && log.warn('[域名同步] 读取失败：' + e.message);
    return;
  }

  const mainUrl = 'https://' + d.main;
  const commentUrl = 'https://' + d.comment;
  const changed = [];

  // 1) 主站 URL
  if (writeIfChanged(path.join(BLOG_ROOT, '_config.yml'), function (s) {
    return s.replace(/^(url:\s*)\S+(\s*#.*)?$/m, function (m, a, c) {
      return a + mainUrl + (c || '');
    });
  })) changed.push('_config.yml');

  // 2) CNAME（整文件就是域名）
  if (writeIfChanged(path.join(BLOG_ROOT, 'source', 'CNAME'), function (s) {
    return d.main + '\n';
  })) changed.push('source/CNAME');

  // 3) butterfly：评论 serverURL + 邮件图标
  if (writeIfChanged(path.join(BLOG_ROOT, '_config.butterfly.yml'), function (s) {
    let out = s.replace(/^(\s*serverURL:\s*)\S+(\s*#.*)?$/m, function (m, a, c) {
      return a + commentUrl + (c || '');
    });
    out = out.replace(/^(\s*fa-solid fa-envelope:\s*mailto:)\S+(\s*\|\|.*)?$/m, function (m, a, c) {
      return a + d.email + (c || '');
    });
    return out;
  })) changed.push('_config.butterfly.yml');

  // 4) 关于我邮箱
  if (writeIfChanged(path.join(BLOG_ROOT, 'source', 'about', 'index.md'), function (s) {
    return s.replace(/^(- 邮箱：)\S+/m, function (m, a) { return a + d.email; });
  })) changed.push('about/index.md');

  // 5) markdown.md 两处示例链接
  if (writeIfChanged(path.join(BLOG_ROOT, 'source', '_posts', 'markdown.md'), function (s) {
    return s.replace(/^(\[blog\]:\s*)\S+/gm, function (m, a) { return a + mainUrl; });
  })) changed.push('markdown.md');

  // 6) comment-system-dev.md 配置示例
  if (writeIfChanged(path.join(BLOG_ROOT, 'source', '_posts', 'comment-system-dev.md'), function (s) {
    return s.replace(/^(\s*serverURL:\s*)\S+(\s*#.*)?$/m, function (m, a, c) {
      return a + commentUrl + (c || '');
    });
  })) changed.push('comment-system-dev.md');

  // 7) 同步到内存配置，使本次生成立即生效（_config.yml 已在上一步改好，
  //    但 Hexo 启动时已读入内存，需手动覆盖）
  try {
    hexo.config.url = mainUrl;
    if (hexo.theme && hexo.theme.config) {
      hexo.theme.config.waline = hexo.theme.config.waline || {};
      hexo.theme.config.waline.serverURL = commentUrl;
    }
  } catch (e) {}

  log && log.info('[域名同步] 主站=' + d.main + ' 评论=' + d.comment + ' 邮箱=' + d.email
    + (changed.length ? ' | 已更新：' + changed.join('、') : ' | 无变化'));
}

// 脚本加载时立即同步一次：此时 Hexo 尚未读取 source 文章，
// 保证文章正文里的域名示例也能用上 TXT 里的新值。
syncDomains(hexo.log);

// 生成前再同步一次兜底（并覆盖内存中的 config.url / theme serverURL）
hexo.extend.filter.register('before_generate', function () {
  syncDomains(hexo.log);
});
