/**
 * Genuine Circular Singly Linked List (CLL) implementation
 * for Round Robin CPU Scheduling.
 *
 * Maintains a single `last` pointer:
 *  - When empty: `last === null`
 *  - Head (first node) is always `last.next`
 *  - Single node: `last.next === last`
 */

class CLLNode {
  constructor(data) {
    this.data = data; // { id, burstTime, remainingTime, color, arrivalTime, completionTime }
    this.next = null;
  }
}

class CircularLinkedList {
  constructor() {
    this.last = null;
    this.size = 0;
  }

  /**
   * Returns true if the circular linked list contains no nodes.
   */
  isEmpty() {
    return this.last === null;
  }

  /**
   * Returns the first node (head) using `last.next`.
   */
  getHead() {
    return this.last ? this.last.next : null;
  }

  /**
   * Inserts a new node at the tail of the circular linked list in O(1) time.
   * Updates `last` pointer and preserves the circular link `last.next = head`.
   */
  insert(data) {
    const newNode = new CLLNode(data);

    if (this.isEmpty()) {
      newNode.next = newNode; // points to itself
      this.last = newNode;
    } else {
      newNode.next = this.last.next; // new node points to head
      this.last.next = newNode;      // old last points to new node
      this.last = newNode;           // update last pointer
    }

    this.size += 1;
    return newNode;
  }

  /**
   * Finds the predecessor node of `targetNode` by traversing the ring.
   */
  findPrev(targetNode) {
    if (this.isEmpty() || !targetNode) return null;

    let ptr = this.last;
    let steps = 0;
    while (steps < this.size) {
      if (ptr.next === targetNode) {
        return ptr;
      }
      ptr = ptr.next;
      steps += 1;
    }
    return null;
  }

  /**
   * Deletes `targetNode` from the circular singly linked list.
   * Properly handles all 4 cases:
   *  1. Only remaining node (`targetNode === last && last.next === last`)
   *  2. Last node (`targetNode === last`)
   *  3. Head node (`targetNode === last.next`)
   *  4. Middle node
   *
   * Returns an object describing the operation and the next node to execute.
   */
  deleteNode(targetNode) {
    if (this.isEmpty() || !targetNode) {
      return {
        deleted: false,
        deletionCase: "none",
        nextNode: null,
        description: "List is empty; nothing to delete."
      };
    }

    const removedId = targetNode.data.id;

    // Case 1: Only remaining node in the circular linked list
    if (this.size === 1 && targetNode === this.last && this.last.next === this.last) {
      targetNode.next = null;
      this.last = null;
      this.size = 0;
      return {
        deleted: true,
        deletionCase: "only",
        removedId,
        prevId: null,
        nextId: null,
        nextNode: null,
        newLastId: null,
        description: `Deleted ${removedId} (only node): last set to null, current set to null → EMPTY LIST.`
      };
    }

    const prev = this.findPrev(targetNode);
    if (!prev) {
      return {
        deleted: false,
        deletionCase: "missing",
        nextNode: this.getHead(),
        description: `Node ${removedId} was not found in the circular list.`
      };
    }

    const nextNode = targetNode.next;
    let deletionCase = "middle";
    let description = "";

    if (targetNode === this.last) {
      // Case 2: Deleting the last node
      deletionCase = "last";
      prev.next = this.last.next; // preserve link to head
      this.last = prev;           // move last pointer backward to prev
      description = `Deleted ${removedId} (last node): updated last → ${prev.data.id} and ${prev.data.id}.next → ${nextNode.data.id}.`;
    } else if (targetNode === this.last.next) {
      // Case 3: Deleting the head (first) node
      deletionCase = "head";
      this.last.next = nextNode;  // last now points to new head
      description = `Deleted ${removedId} (head node): updated last.next (${this.last.data.id}.next) → ${nextNode.data.id}.`;
    } else {
      // Case 4: Deleting a middle node
      deletionCase = "middle";
      prev.next = nextNode;
      description = `Deleted ${removedId} (middle node): bypassed link ${prev.data.id}.next → ${nextNode.data.id}.`;
    }

    // Detach removed node cleanly
    targetNode.next = null;
    this.size -= 1;

    return {
      deleted: true,
      deletionCase,
      removedId,
      prevId: prev.data.id,
      nextId: nextNode.data.id,
      nextNode,
      newLastId: this.last ? this.last.data.id : null,
      description
    };
  }

  /**
   * Returns an ordered array of nodes starting from head (`last.next`) to `last`.
   */
  toNodeArray() {
    const nodes = [];
    if (this.isEmpty()) return nodes;

    let ptr = this.last.next; // start at head via last.next
    do {
      nodes.push(ptr);
      ptr = ptr.next;
    } while (ptr !== this.last.next);

    return nodes;
  }

  /**
   * Clears all nodes from the circular linked list.
   */
  clear() {
    if (!this.isEmpty()) {
      let ptr = this.last.next;
      for (let i = 0; i < this.size; i += 1) {
        const next = ptr.next;
        ptr.next = null;
        ptr = next;
      }
    }
    this.last = null;
    this.size = 0;
  }
}

/**
 * Pure Round Robin simulation runner using CircularLinkedList.
 * Used by the Time Quantum Comparison section to evaluate alternate quantums
 * without disturbing the live interactive simulation state.
 */
function simulateRoundRobinSummary(processConfigs, timeQuantum) {
  if (!processConfigs.length || timeQuantum < 1) {
    return {
      timeQuantum,
      avgWaitingTime: 0,
      avgTurnaroundTime: 0,
      contextSwitches: 0,
      totalRounds: 0,
      totalTime: 0
    };
  }

  const list = new CircularLinkedList();
  const records = [];

  for (const proc of processConfigs) {
    const record = {
      id: proc.id,
      burstTime: proc.burstTime,
      remainingTime: proc.burstTime,
      arrivalTime: 0,
      completionTime: 0
    };
    list.insert(record);
    records.push(record);
  }

  let current = list.getHead();
  let clock = 0;
  let round = 1;
  let remainingInRound = list.size;
  let prevPid = null;
  let contextSwitches = 0;
  let totalRoundsCompleted = 0;

  while (!list.isEmpty()) {
    const proc = current.data;
    const execTime = Math.min(timeQuantum, proc.remainingTime);

    if (prevPid !== null && prevPid !== proc.id) {
      contextSwitches += 1;
    }
    prevPid = proc.id;

    clock += execTime;
    proc.remainingTime -= execTime;
    remainingInRound -= 1;

    if (proc.remainingTime === 0) {
      proc.completionTime = clock;
      const result = list.deleteNode(current);
      current = result.nextNode;
    } else {
      current = current.next;
    }

    if (list.isEmpty()) {
      totalRoundsCompleted = round;
    } else if (remainingInRound === 0) {
      round += 1;
      remainingInRound = list.size;
    }
  }

  let totalTAT = 0;
  let totalWT = 0;
  for (const r of records) {
    const tat = r.completionTime - r.arrivalTime;
    const wt = tat - r.burstTime;
    totalTAT += tat;
    totalWT += wt;
  }

  return {
    timeQuantum,
    avgWaitingTime: totalWT / records.length,
    avgTurnaroundTime: totalTAT / records.length,
    contextSwitches,
    totalRounds: totalRoundsCompleted,
    totalTime: clock
  };
}
