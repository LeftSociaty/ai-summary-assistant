/**
 * 通用网页适配器 - 基于 DOM 提取内容
 */
class GenericAdapter extends BaseAdapter {
    constructor(url, title) {
        super(url, title);
        this.name = 'generic';
    }

    matches(url) {
        return true; // 作为兜底适配器
    }

    async getContent() {
        // 通用适配器的 getContent 在 sidepanel.js 中是通过 chrome.runtime.sendMessage 触发的
        // 这里保留逻辑以防未来直接调用
        return { success: false, error: '请使用 extractGenericContent 消息获取内容' };
    }

    getMetadata() {
        return {
            platform: '通用网页',
            title: this.title
        };
    }
}

if (typeof module !== 'undefined') {
    module.exports = GenericAdapter;
}
