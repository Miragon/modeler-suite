interface AttachedHost {
  /** counts every host attachedHost() made, so a case can tell the ones made during one `create()` */
  readonly serial: number;
  readonly host: HTMLElement;
  readonly wrapper: HTMLElement;
}

/**
 * the hosts attachedHost() made that are still in the document: the keys case finds the canvas of
 * the modeler `create()` mounted there, and hides or disables the host the way a host page does
 */
class AttachedHosts {
  #nextSerial = 0;
  #hosts: AttachedHost[] = [];

  attach(width: number, height: number): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = `width:${width}px;height:${height}px;position:absolute;left:0;top:0;overflow:hidden`;
    const host = document.createElement("div");
    host.style.cssText = "width:100%;height:100%";
    wrapper.append(host);
    document.body.append(wrapper);
    this.#hosts = this.#hosts.filter((entry) => entry.wrapper.isConnected);
    this.#hosts.push({ serial: this.#nextSerial++, host, wrapper });
    return host;
  }

  /**
   * the serial of the next host attachedHost() makes: read before a `create()`, it marks the hosts
   * made during it
   */
  nextSerial(): number {
    return this.#nextSerial;
  }

  /** the host still in the document that holds `element` */
  holding(element: Element): AttachedHost | undefined {
    return this.#live().find((entry) => entry.host.contains(element));
  }

  /** each host still in the document made at or after `firstSerial` in which `lookFor` finds an element */
  madeSince(
    firstSerial: number,
    lookFor: (host: HTMLElement) => Element | null,
  ): Array<{ mount: AttachedHost; element: Element }> {
    return this.#live().flatMap((mount) => {
      const element = mount.serial >= firstSerial ? lookFor(mount.host) : null;
      return element === null ? [] : [{ mount, element }];
    });
  }

  #live(): AttachedHost[] {
    return this.#hosts.filter((entry) => entry.wrapper.isConnected);
  }
}

/** one for the process: a harness calls attachedHost() without a handle on the kit that searches the hosts */
export const attachedHosts = new AttachedHosts();

/**
 * a host element of the given size, attached to the document — what `create()` should mount into
 * (browser only). The returned element sits INSIDE a sized wrapper: the Miragon renderers restyle
 * the container they are given to 100% × 100%, which then resolves against the wrapper
 */
export function attachedHost(width = 800, height = 600): HTMLElement {
  return attachedHosts.attach(width, height);
}

/**
 * the one host an instance was mounted into, with the element found in it, or why the kit cannot
 * tell: `canvasElement()` named nothing, the element it named lies in no attachedHost(), or `count`
 * hosts made since the mark hold what the case looks for, where one must
 */
export type HostSearch =
  | { kind: "found"; mount: AttachedHost; element: Element }
  | { kind: "unnamed" }
  | { kind: "outside" }
  | { kind: "not-one"; count: number };
