/**
 * 通用适配器基类
 */
class BaseAdapter {
    constructor(url, title) {
        this.name = 'base';
        this.url = url;
        this.title = title;
    }

    /**
     * 判断当前URL是否属于该适配器
     * @param {string} url 
     * @returns {boolean}
     */
    matches(url) {
        return false;
    }

    /**
     * 获取页面内容
     * @returns {Promise<{success: boolean, content?: string, error?: string}>}
     */
    async getContent() {
        throw new Error('Method not implemented');
    }

    /**
     * 获取平台特定的额外信息
     * @returns {object}
     */
    getMetadata() {
        return {
            platform: this.name
        };
    }
}

// 导出（如果是 ES Modules，这里用 export）
if (typeof module !== 'undefined') {
    module.exports = BaseAdapter;
}
