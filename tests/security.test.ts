import { describe, expect, it } from 'vitest';
import { csvFormulaSafe, isPrivateHost, isPrivateIp, safeExternalUrl, safeNextPath } from '@/lib/security';

describe('SSRF protections', () => {
  it('blocks private IPv4 and IPv6 addresses', () => {
    for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '172.31.255.254', '192.168.1.1', '169.254.169.254', '::1', 'fe80::1', 'fd12::1', '::ffff:127.0.0.1']) {
      expect(isPrivateIp(ip)).toBe(true);
    }
    expect(isPrivateIp('172.15.0.1')).toBe(false);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });

  it('rejects private/local URLs and credentialed URLs while allowing public URLs', () => {
    expect(isPrivateHost('localhost')).toBe(true);
    expect(isPrivateHost('api.internal')).toBe(true);
    expect(safeExternalUrl('http://172.16.0.5/secret')).toBeNull();
    expect(safeExternalUrl('https://user:pass@alibaba.com/item')).toBeNull();
    expect(safeExternalUrl('http://alibaba.com/item', true)).toBeNull();
    expect(safeExternalUrl('https://www.alibaba.com/product/123.html', true)?.hostname).toBe('www.alibaba.com');
  });
});

describe('safeNextPath', () => {
  it('allows relative internal paths and blocks protocol-relative / backslash redirects', () => {
    expect(safeNextPath('/commandes/42?ok=1')).toBe('/commandes/42?ok=1');
    expect(safeNextPath('//evil.com')).toBeNull();
    expect(safeNextPath('/\\evil.com')).toBeNull();
    expect(safeNextPath('https://evil.com')).toBeNull();
    expect(safeNextPath('commandes')).toBeNull();
  });
});

describe('csvFormulaSafe', () => {
  it('prefixes spreadsheet formula starters while leaving safe numbers intact', () => {
    expect(csvFormulaSafe('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvFormulaSafe('+cmd|calc')).toBe("'+cmd|calc");
    expect(csvFormulaSafe('-1+1')).toBe("'-1+1");
    expect(csvFormulaSafe('@HYPERLINK')).toBe("'@HYPERLINK");
    expect(csvFormulaSafe('\t=1')).toBe("'\t=1");
    expect(csvFormulaSafe(-150.5)).toBe('-150.5');
    expect(csvFormulaSafe('-150.5')).toBe('-150.5');
    expect(csvFormulaSafe('Gants nitrile')).toBe('Gants nitrile');
  });
});
