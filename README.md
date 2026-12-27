# round_robin_priorityScheduling
# Round Robin CPU Scheduling Using Circular Linked List

An interactive web-based visualization of the **Round Robin CPU Scheduling Algorithm** using a **Circular Singly Linked List**.

## 📌 Project Overview

Round Robin is a CPU scheduling algorithm in which each process gets a fixed amount of CPU time, known as a **Time Quantum**. If a process does not complete within its allocated time, it is moved to the next turn in the ready queue. Completed processes are removed from the queue.

This project demonstrates how a Circular Singly Linked List can efficiently manage the ready queue by allowing processes to execute in a continuous cyclic order.

The prototype provides a visual and interactive environment to understand process execution, linked list operations, CPU scheduling, and performance analysis.

## 🎯 Objectives

- Implement Round Robin CPU Scheduling using a Circular Singly Linked List.
- Dynamically add and manage processes.
- Visualize the circular linked list and process execution.
- Demonstrate insertion and deletion of nodes.
- Generate a Gantt chart representing CPU execution.
- Calculate waiting time and turnaround time.
- Understand the effect of different time quantum values on scheduling.

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript
- React (if used in the implementation)

## ⚙️ Key Features

- **Interactive Dashboard:** Displays process statistics and scheduling information.
- **Dynamic Process Management:** Add and configure processes with custom burst times.
- **Circular Linked List Visualization:** Displays nodes connected in a circular structure.
- **CPU Scheduling Simulation:** Execute processes step by step or automatically.
- **Process Deletion:** Automatically removes completed processes from the ready queue.
- **Gantt Chart:** Generates a visual representation of process execution.
- **Performance Analysis:** Calculates waiting time, turnaround time, and their averages.
- **Time Quantum Comparison:** Experiment with different time quantum values.
- **Reset Functionality:** Restart the simulation with default values.

## 🧪 Default Simulation

The project includes the following default test case:

| Process | Burst Time |
|---|---:|
| P1 | 5 |
| P2 | 3 |
| P3 | 8 |
| P4 | 2 |

**Time Quantum:** 3 units

### Execution Sequence

P1 → P2 → P3 → P4 → P1 → P3 → P3

### Gantt Chart

| Process | Execution Time |
|---|---|
| P1 | 0–3 |
| P2 | 3–6 |
| P3 | 6–9 |
| P4 | 9–11 |
| P1 | 11–13 |
| P3 | 13–16 |
| P3 | 16–18 |

## 📊 Performance Analysis

| Process | Burst Time | Completion Time | Turnaround Time | Waiting Time |
|---|---:|---:|---:|---:|
| P1 | 5 | 13 | 13 | 8 |
| P2 | 3 | 6 | 6 | 3 |
| P3 | 8 | 18 | 18 | 10 |
| P4 | 2 | 11 | 11 | 9 |

**Average Turnaround Time:** 12.00 units

**Average Waiting Time:** 7.50 units

### Formulas

- Turnaround Time = Completion Time − Arrival Time
- Waiting Time = Turnaround Time − Burst Time

All processes are assumed to arrive at time 0.

## 🧠 Data Structure Used

**Circular Singly Linked List**

Each process is represented by a node containing:

- Process ID
- Burst Time
- Remaining Time
- Next Pointer

The last node points back to the first node, forming a circular structure.

A `last` pointer maintains the end of the list, while `last->next` provides access to the first process.

This structure supports efficient insertion at the end and removal of completed processes without shifting elements.

## ⏱️ Complexity Analysis

| Operation | Time Complexity |
|---|---|
| Add Process | O(1) |
| Delete Completed Process | O(1) |
| Space Complexity | O(n) |

The scheduling operation depends on the number of execution slices and the number of processes.

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone <your-repository-url>
```

### 2. Navigate to the Project Folder

```bash
cd round-robin-cpu-scheduler
```

### 3. Install Dependencies

If the project uses React and npm:

```bash
npm install
```

### 4. Run the Application

```bash
npm run dev
```

Open the local URL displayed in your terminal to access the prototype.

## 🎓 Academic Information

- **Course:** Data Structures and Its Applications
- **Course Code:** 1BCS305


## 👨‍💻 Author

**Rahul Raj**

B.E. Computer Science and Engineering

BMS Institute of Technology & Management

## 📄 Conclusion

This project demonstrates the practical application of a Circular Singly Linked List in Round Robin CPU Scheduling. Through interactive visualization and simulation, it provides a better understanding of cyclic process execution, dynamic node deletion, and CPU scheduling performance metrics.
