import type { ClashType, VpsMap } from '../../../types';
import { PsUtil } from '../../../shared/ps';

export class ClashClient {
    private confuseConfig: ClashType;

    constructor(confuseConfig: ClashType) {
        this.confuseConfig = confuseConfig;
    }

    public getOriginConfig(vpsMap: VpsMap): ClashType {
        try {
            const names = new Map<string, string>();
            this.confuseConfig.proxies = this.restoreProxies(this.confuseConfig.proxies, vpsMap, names);
            this.confuseConfig['proxy-groups'] = this.confuseConfig?.['proxy-groups']?.map(group => {
                if (group.proxies) {
                    group.proxies = this.updateProxiesGroups(group.proxies, names);
                }
                return group;
            });

            return this.confuseConfig;
        } catch (error: any) {
            throw new Error(`Get origin config failed: ${error.message || error}, function trace: ${error.stack}`);
        }
    }

    private restoreProxies(
        proxies: Array<Record<string, string>> | null,
        vpsMap: VpsMap,
        names: Map<string, string>
    ): Array<Record<string, string>> {
        const result: Array<Record<string, string>> = [];
        if (!proxies) {
            return result;
        }
        const used = new Set<string>();
        for (const proxy of proxies) {
            try {
                const [originPs, confusePs] = PsUtil.getPs(proxy.name);
                if (vpsMap.has(confusePs)) {
                    const vps = vpsMap.get(confusePs)!;
                    const confuseName = proxy.name;
                    let node: Record<string, any> = proxy;
                    if (vps.originProxy) {
                        node = { ...vps.originProxy };
                    } else {
                        vps.restoreClash(proxy, originPs);
                    }
                    let name: string = node.name;
                    for (let i = 2; used.has(name); i++) {
                        name = `${node.name} ${i}`;
                    }
                    used.add(name);
                    node.name = name;
                    names.set(confuseName, name);
                    result.push(node as Record<string, string>);
                }
            } catch (error: any) {
                console.warn(`Restore proxies failed: ${error.message || error}, function trace: ${error.stack}`);
                continue;
            }
        }

        return result;
    }

    private updateProxiesGroups(proxies: string[], names: Map<string, string>): string[] {
        try {
            return proxies.map(proxy => names.get(proxy) ?? PsUtil.getPs(proxy)[0]);
        } catch (error: any) {
            throw new Error(`Update proxies groups failed: ${error.message || error}, function trace: ${error.stack}`);
        }
    }
}

