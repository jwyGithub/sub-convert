import { describe, expect, it } from 'vitest';
import { Parser } from '../../../src/core/parser';
import { getYamlProxies } from '../../../src/core/parser/yaml';
import { SingboxClient } from '../../../src/core/restore/client/singbox';

const uuid = '11111111-1111-1111-1111-111111111111';

async function parse(proxy: Record<string, any>) {
    const parser = new Parser([]);
    await parser.parse(getYamlProxies([proxy] as any));
    const [[confusePs, vps]] = Array.from(parser.vpsMap);
    return { parser, vps, confusePs, confuseLink: parser.urls[0] };
}

describe('yaml -> link -> restore', () => {
    it.each([
        { type: 'vless', uuid },
        { type: 'trojan', password: 'p' },
        { type: 'ss', cipher: 'aes-128-gcm', password: 'p' },
        { type: 'hysteria2', password: 'p' },
        { type: 'tuic', uuid, password: 'p' },
        { type: 'anytls', password: 'p' }
    ])('keeps IPv6 server of $type', async node => {
        const { vps } = await parse({ ...node, name: 'v6', server: '2001:db8::1', port: 443 });
        const restored = vps.restoreClash({}, 'v6');

        expect(restored.server).toBe('2001:db8::1');
    });

    const xhttp = {
        name: 'x',
        type: 'vless',
        server: 'real.example.com',
        port: 443,
        uuid,
        tls: true,
        servername: 'sni.example.com',
        flow: 'xtls-rprx-vision',
        encryption: 'mlkem768x25519plus.native.0rtt.KEY',
        network: 'xhttp',
        'xhttp-opts': {
            path: '/p?ed=1&a=b',
            host: 'h.example.com',
            mode: 'auto',
            xPaddingBytes: '100-1000',
            downloadSettings: { address: 'down.example.com', port: 443 }
        }
    };

    it('hides xhttp from the backend and restores it for clash', async () => {
        const { vps, confuseLink } = await parse(xhttp);
        const sent = new URL(confuseLink);

        expect(sent.searchParams.get('type')).toBe('ws');
        expect(sent.searchParams.get('encryption')).toBe('none');
        expect(confuseLink).not.toContain('down.example.com');

        const restored = vps.restoreClash({ network: 'ws', 'ws-opts': {} } as any, 'x');

        expect(restored.network).toBe('xhttp');
        expect(restored['ws-opts']).toBeUndefined();
        expect(restored['xhttp-opts']).toEqual(xhttp['xhttp-opts']);
        expect(restored.encryption).toBe(xhttp.encryption);
        expect(restored.flow).toBe(xhttp.flow);
    });

    it('drops xhttp nodes from sing-box output', async () => {
        const { parser, confusePs } = await parse(xhttp);
        const tag = new URL(parser.urls[0]).hash.slice(1);
        const confused = decodeURIComponent(tag);

        expect(confused).toContain(confusePs);

        const result = new SingboxClient({
            outbounds: [
                { type: 'selector', tag: 'select', outbounds: [confused, 'direct'] },
                { type: 'vless', tag: confused }
            ]
        } as any).getOriginConfig(parser.vpsMap);

        expect(result.outbounds).toEqual([{ type: 'selector', tag: 'select', outbounds: ['direct'] }]);
    });
});
