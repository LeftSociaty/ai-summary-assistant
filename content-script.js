// 通用文档AI助手 - 内容脚本
// 负责在页面中运行提取逻辑并响应来自扩展的消息

// 监听来自扩展的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'extractPageContent') {
        const result = extractContent();
        sendResponse(result);
        return true;
    }
});

/**
 * 提取页面内容逻辑
 */
function extractContent() {
    try {
        // 这里可以直接复用 GenericAdapter 的逻辑，或者通过注入脚本的方式
        // 简单起见，我们在这里实现全页面提取

        // 1. 尝试找到正文容器 (常见类名)
        const mainSelectors = ['article', 'main', '.content', '.post-content', '.article-content'];
        let container = null;
        for (const selector of mainSelectors) {
            const el = document.querySelector(selector);
            if (el && el.innerText.length > 500) {
                container = el;
                break;
            }
        }

        // 2. 如果没找到特定容器，使用 body
        container = container || document.body;

        // 3. 克隆并清洗
        const clone = container.cloneNode(true);
        const distractors = clone.querySelectorAll('script, style, nav, footer, aside, .sidebar, .ads, .comment-section');
        distractors.forEach(d => d.remove());

        let text = clone.innerText || clone.textContent;
        text = text.replace(/\s+/g, ' ').replace(/\n+/g, '\n').trim();

        return {
            success: true,
            content: text.substring(0, 15000), // 截断
            title: document.title,
            url: window.location.href
        };
    } catch (e) {
        return { success: false, error: e.message };
    }
}
