'use strict';
'require view';
'require rpc';

const callFlClashStatus = rpc.declare({
	object: 'luci.flclash',
	method: 'status',
	expect: {}
});

return view.extend({
	load: function() {
		return callFlClashStatus().catch(function() { return {}; });
	},

	render: function(status) {
		const host = window.location.hostname || status.router_ip || '192.168.1.1';
		const port = status.api_port || 9090;
		const apiBase = `${window.location.protocol === 'https:' ? 'https' : 'http'}://${host}:${port}`;
		const secret = status.api_secret || '';
		const sessionId = (typeof L !== 'undefined' && L.env && L.env.sessionid) ? L.env.sessionid : '';
		const ubusUrl = `${window.location.origin}/ubus`;

		// Full-bleed integration inside OpenWrt Argon / Bootstrap LuCI themes
		const style = E('style', {}, [
			'#maincontent, .main-right #maincontent, #maincontent > .container { max-width: none !important; padding: 6px 10px !important; margin: 0 !important; }',
			'.flclash-host { position: relative; width: 100%; height: calc(100vh - 68px); min-height: 680px; background: #141010; border-radius: 18px; overflow: hidden; box-shadow: 0 8px 32px rgba(0,0,0,0.22); }',
			'.flclash-frame { width: 100%; height: 100%; border: 0; display: block; background: #141010; }'
		].join('\n'));

		const uiSrc = `${L.resource('flclash-ui/index.html')}?embedded=1`;
		const frame = E('iframe', {
			'class': 'flclash-frame',
			'src': uiSrc,
			'title': 'FlClash Dashboard',
			'allow': 'clipboard-write'
		});

		const sendContext = function() {
			if (!frame.contentWindow) return;
			frame.contentWindow.postMessage({
				type: 'flclash:init',
				payload: {
					embedded: true,
					apiBase: apiBase,
					apiSecret: secret,
					ubusUrl: ubusUrl,
					ubusSession: sessionId,
					initialStatus: status
				}
			}, window.location.origin);
		};

		window.addEventListener('message', function(ev) {
			if (ev.origin !== window.location.origin) return;
			if (ev.data && ev.data.type === 'flclash:ready') {
				sendContext();
			} else if (ev.data && ev.data.type === 'flclash:open-standalone') {
				window.open(L.resource('flclash-ui/index.html'), '_blank', 'noopener');
			}
		});

		frame.addEventListener('load', sendContext);

		return E('div', { 'class': 'flclash-host' }, [style, frame]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
