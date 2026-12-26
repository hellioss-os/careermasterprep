import { BlockList, isIP } from "node:net";

const blocked4 = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], // this network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier NAT, and one cloud's metadata address
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, and most clouds' metadata address
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // reserved
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // old IPv6 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved and broadcast
  ["168.63.129.16", 32], // Azure's internal service, although the range is public
] as const)
  blocked4.addSubnet(net, bits, "ipv4");

const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");
const blocked6 = new BlockList();
for (const [net, bits] of [
  ["2001::", 23], // protocol assignments, including Teredo
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4, which carries an IPv4 address
  ["3fff::", 20], // documentation
] as const)
  blocked6.addSubnet(net, bits, "ipv6");

/** True only for an ordinary address on the public internet. Mapped, translated and local IPv6 fall outside 2000::/3. */
export function isPublicAddress(ip: string): boolean {
  switch (isIP(ip)) {
    case 4:
      return !blocked4.check(ip, "ipv4");
    case 6:
      return !ip.includes("%") && global6.check(ip, "ipv6") && !blocked6.check(ip, "ipv6");
    default:
      return false;
  }
}
