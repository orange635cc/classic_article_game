# 文言连连看 · 十分钟通关

文言文连连看，单机 H5 短时练习工具，Vibe Coding 课程项目。把文言词句和释义做成连连看配对游戏，十分钟刷一轮，适合碎片时间巩固考纲文言知识。

## 三个题库

- **高频实词**：考纲实词，一词多义与古今异义
- **常见虚词**：十八虚词，一词多用法配对
- **文言句译**：经典名句，整句翻译对译

每局从题池中抽 6 组配对，题池数据在 `static/js/pool-a.js`、`pool-b.js`、`pool-c.js`，增删题目直接改对应文件即可。

## 快速开始

```bash
uv run python app.py
# 或
pip install flask && python app.py
```

浏览器打开 http://127.0.0.1:5000 。也可以直接双击打开 `static/index.html`，游戏逻辑全在前端，Flask 只负责发静态文件。

## 结构

```
app.py              Flask 静态文件服务（127.0.0.1:5000）
static/index.html   游戏页面
static/js/app.js    游戏逻辑
static/js/data.js   题库装配
static/js/pool-*.js 三个题池数据
static/css/         样式
```

技术栈：Python 3.10+ / Flask / 原生 HTML、CSS、JavaScript，无前端框架。
