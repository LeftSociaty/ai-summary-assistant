/**
 * 飞书适配器 - 基于 OpenAPI 获取内容
 */
class FeishuAdapter extends BaseAdapter {
    constructor(url, title) {
        super(url, title);
        this.name = 'feishu';
    }

    matches(url) {
        return url.includes('feishu.cn') || url.includes('larksuite.com');
    }

    async getContent() {
        // 解析文档Token
        const match = this.url.match(/\/(docx|wiki)\/([a-zA-Z0-9]{22,27})/);
        if (!match) {
            return { success: false, error: '无法从当前页面识别飞书文档' };
        }

        const docType = match[1];
        const docToken = match[2];

        // 向 Background 发送请求通过 API 获取
        return new Promise((resolve) => {
            chrome.runtime.sendMessage({
                action: 'getDocContent',
                docToken: docToken,
                docType: docType
            }, (response) => {
                resolve(response);
            });
        });
    }

    getMetadata() {
        const match = this.url.match(/\/(docx|wiki)\/([a-zA-Z0-9]{22,27})/);
        return {
            platform: '飞书文档',
            docType: match ? match[1] : null,
            docToken: match ? match[2] : null,
            title: this.title
        };
    }
}

if (typeof module !== 'undefined') {
    module.exports = FeishuAdapter;
}
