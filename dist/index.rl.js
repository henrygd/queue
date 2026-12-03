/**
 * This version of `@henrygd/queue` supports rate limiting.
 * @module
 */
let Promize = Promise;
let newQueue = (concurrency, rate, interval) => {
  let active = 0;
  let size = 0;
  let head;
  let tail;
  let resolveDonePromise;
  let donePromise;
  let queue;
  let scheduled = false;
  let startTimes = [];
  let afterRun = () => {
    active--;
    if (--size) {
      run();
    } else {
      donePromise = resolveDonePromise?.();
    }
  };
  let run = (r) => {
    if (scheduled || !head) return;
    if (active >= concurrency) return;
    if (rate !== void 0 && interval !== void 0) {
      let now = Date.now();
      startTimes = startTimes.filter((t) => now - t < interval);
      if (startTimes.length >= rate) {
        scheduled = true;
        let oldestStart = startTimes[0];
        let delay = interval - (now - oldestStart);
        setTimeout(() => {
          scheduled = false;
          run();
        }, delay);
        return;
      }
      startTimes.push(now);
    }
    active++;
    let curHead = head;
    head = head.a;
    try {
      r = curHead.p();
    } catch (e) {
      r = Promize.reject(e);
    }
    r.then(
      (v) => (curHead.c(v), afterRun()),
      (e) => (curHead.b(e), afterRun())
    );
    if (head && active < concurrency) {
      run();
    }
  };
  return queue = {
    add(p) {
      let node = { p };
      let promise = new Promize((res, rej) => {
        node.c = res;
        node.b = rej;
      });
      if (head) {
        tail = tail.a = node;
      } else {
        tail = head = node;
      }
      size++;
      run();
      return promise;
    },
    done: () => {
      if (!size) {
        return Promize.resolve();
      }
      if (donePromise) {
        return donePromise;
      }
      return donePromise = new Promize((resolve) => resolveDonePromise = resolve);
    },
    clear() {
      for (let node = head; node; node = node.a) {
        node.b(Error("Queue cleared"));
      }
      head = tail = null;
      size = active;
      startTimes = [];
      if (!size && donePromise) {
        donePromise = resolveDonePromise?.();
      }
    },
    active: () => active,
    size: () => size,
    all: (fns) => Promize.all(fns.map((fn) => queue.add(typeof fn === "function" ? fn : () => fn)))
  };
};
export {
  newQueue
};
