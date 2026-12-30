function choice(id, type, topic, difficulty, prompt, options, correct, explanation, extra = {}) {
  const mapped = options.map((text, i) => ({ id: String.fromCharCode(97 + i), text }))
  const answer = Array.isArray(correct) ? correct.map((i) => mapped[i].id) : mapped[correct].id
  return {
    id,
    type,
    topic,
    difficulty,
    prompt,
    code: extra.code || null,
    image: null,
    options: type === 'fill' ? [] : mapped,
    correct: type === 'fill' ? extra.acceptable : answer,
    explanation,
    timeLimit: extra.time || 20,
    flagged: false,
    flagReasons: [],
  }
}

function fill(id, topic, difficulty, prompt, acceptable, explanation, time = 20) {
  return {
    id,
    type: 'fill',
    topic,
    difficulty,
    prompt,
    code: null,
    image: null,
    options: [],
    correct: acceptable,
    explanation,
    timeLimit: time,
    flagged: false,
    flagReasons: [],
  }
}

export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Blood', description: 'Win your first match.' },
  { id: 'hot-streak', name: 'Hot Streak', description: 'Land 5 correct answers in a row in one match.' },
  { id: 'veteran', name: 'Veteran', description: 'Finish 10 matches.' },
  { id: 'perfect', name: 'Perfect Paper', description: 'Answer at least 5 questions with 100% accuracy.' },
  { id: 'scholar', name: 'Scholar', description: 'Reach 500 XP.' },
]

export const SAMPLE_QUIZZES = [
  {
    title: 'Python Output Prediction',
    subject: 'Python',
    topic: 'Python',
    folder: 'Samples',
    questions: [
      choice('py1', 'code_output', 'Python', 'easy', 'What is printed?', ['3', '4', '[1, 2, 3, 4]', 'Error'], 1, 'b refers to the same list object as a. append mutates that object, so len(a) is 4.', { code: 'a = [1, 2, 3]\nb = a\nb.append(4)\nprint(len(a))', time: 20 }),
      choice('py2', 'code_output', 'Python', 'medium', 'What is printed?', ['[1] [2]', '[1] [1, 2]', '[1] [2, 1]', 'TypeError'], 1, 'The default list is created once, when the function is defined. Both calls share and grow that same list.', { code: 'def add(item, bucket=[]):\n    bucket.append(item)\n    return bucket\nprint(add(1), add(2))', time: 25 }),
      choice('py3', 'code_output', 'Python', 'easy', 'What is printed?', ['False True False', 'True True False', 'False False False', 'False True True'], 0, 'Empty containers and empty strings are falsy. A list is truthy even when its only item is 0.', { code: "print(bool([]), bool([0]), bool(''))", time: 15 }),
      choice('py4', 'code_output', 'Python', 'easy', 'What is printed?', ['None 1', '2 1', '2 3', 'KeyError'], 1, "dict.get returns the default only when the key is missing. Existing key 'a' returns 1, not the default 3.", { code: "d = {'a': 1}\nprint(d.get('b', 2), d.get('a', 3))", time: 20 }),
      choice('py5', 'code_output', 'Python', 'hard', 'What is printed?', ['0 2', '2 2', '0 0', 'NameError'], 1, 'The lambdas close over the same comprehension variable. After the loop that variable is 2, so every lambda returns 2.', { code: 'funcs = [lambda: i for i in range(3)]\nprint(funcs[0](), funcs[2]())', time: 30 }),
    ],
  },
  {
    title: 'DSA Interview Drill',
    subject: 'DSA',
    topic: 'DSA',
    folder: 'Samples',
    questions: [
      choice('dsa1', 'mcq', 'DSA', 'easy', 'What is the time complexity of checking balanced brackets with a stack?', ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], 2, 'Each character is pushed or popped at most once, so the scan is linear in the length of the string.', { time: 15 }),
      choice('dsa2', 'mcq', 'DSA', 'easy', 'Binary search on a sorted array of n elements has which worst-case time?', ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'], 1, 'Each comparison discards half of the remaining range, so the number of steps is logarithmic.', { time: 15 }),
      choice('dsa3', 'mcq', 'DSA', 'medium', 'Which structure supports average-case O(1) lookup by key?', ['Sorted array', 'Hash table', 'Binary heap', 'Queue'], 1, 'A hash table maps a key to a bucket in average constant time. The others need a search or do not index by arbitrary keys.', { time: 15 }),
      choice('dsa4', 'mcq', 'DSA', 'medium', 'Why does BFS find the fewest edges in an unweighted path?', ['It tries the longest edge first', 'It expands nodes in order of distance from the source', 'It sorts the graph first', 'It memos every subset'], 1, 'A queue expands level by level. The first time the target is reached, no shorter unweighted path exists.', { time: 25 }),
      choice('dsa5', 'mcq', 'DSA', 'medium', 'The classic one-pass hashmap solution for Two Sum uses how much extra space?', ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'], 2, 'The map stores the values seen so far, which can include every element, so extra space is linear.', { time: 20 }),
    ],
  },
  {
    title: 'SQL Interview Drill',
    subject: 'SQL',
    topic: 'SQL',
    folder: 'Samples',
    questions: [
      choice('sql1', 'sql', 'SQL', 'easy', 'Which join returns only rows that match in both tables?', ['LEFT JOIN', 'INNER JOIN', 'FULL OUTER JOIN', 'CROSS JOIN'], 1, 'INNER JOIN keeps the intersection. LEFT and FULL keep unmatched rows; CROSS JOIN pairs every row.', { time: 15 }),
      choice('sql2', 'sql', 'SQL', 'hard', 'In a window with no PARTITION BY, what does ROW_NUMBER() do when two rows tie on ORDER BY?', ['It assigns both the same number and skips the next', 'It assigns both the same number and does not skip', 'It still assigns distinct consecutive numbers', 'It raises an error'], 2, 'ROW_NUMBER always emits unique consecutive values. RANK repeats and skips; DENSE_RANK repeats without skipping.', { code: 'SELECT name, ROW_NUMBER() OVER (ORDER BY score DESC) AS rn\nFROM results;', time: 30 }),
      choice('sql3', 'sql', 'SQL', 'medium', 'Where should a condition on an aggregate, such as COUNT(*) > 2, be written?', ['WHERE', 'HAVING', 'ON, always', 'GROUP BY'], 1, 'WHERE filters rows before grouping. HAVING filters groups after aggregates are computed.', { time: 20 }),
      choice('sql4', 'sql', 'SQL', 'medium', 'What does `WHERE bonus = NULL` return in standard SQL?', ['Rows whose bonus is null', 'Rows whose bonus is not null', 'No rows', 'Every row'], 2, 'Comparisons with NULL yield UNKNOWN, not TRUE. Use IS NULL to test for nulls.', { code: 'SELECT * FROM employees WHERE bonus = NULL;', time: 20 }),
      choice('sql5', 'sql', 'SQL', 'medium', 'A LEFT JOIN from orders to customers keeps which rows when a customer id does not match?', ['The order, with null customer columns', 'Neither row', 'Only the customer', 'A cross product of both tables'], 0, 'LEFT JOIN preserves every left row. Unmatched right-hand columns are null.', { time: 20 }),
    ],
  },
  {
    title: 'DBMS Fundamentals',
    subject: 'DBMS',
    topic: 'DBMS',
    folder: 'Samples',
    questions: [
      choice('db1', 'multi', 'DBMS', 'medium', 'Which properties are part of ACID?', ['Atomicity', 'Creativity', 'Isolation', 'Durability'], [0, 2, 3], 'ACID is Atomicity, Consistency, Isolation, and Durability. Creativity is not a transaction property.', { time: 25 }),
      choice('db2', 'mcq', 'DBMS', 'easy', 'Which normal form removes repeating groups and requires atomic column values?', ['1NF', '2NF', 'BCNF', '4NF'], 0, 'First normal form requires each column to hold a single value and forbids repeating groups.', { time: 15 }),
      choice('db3', 'mcq', 'DBMS', 'medium', 'A non-clustered index typically stores:', ['The whole table sorted on disk', 'Key values plus pointers to rows', 'Only foreign keys', 'Undo logs'], 1, 'The heap or clustered index holds the rows. A secondary index stores keys and locators back to those rows.', { time: 20 }),
      choice('db4', 'mcq', 'DBMS', 'hard', 'What anomaly does a dirty read represent?', ['Reading a row that was never inserted', 'Reading another transaction’s uncommitted write', 'Reading the same row twice and getting two versions after a commit', 'Two writes lost because locks were fair'], 1, 'A dirty read sees data that the writer may still roll back. Read committed and stronger levels prevent it.', { time: 25 }),
      choice('db5', 'tf', 'DBMS', 'easy', 'A primary key column may contain NULL in the relational model.', ['True', 'False'], 1, 'A primary key identifies a row, so every key column must be non-null and the key must be unique.', { time: 12 }),
    ],
  },
  {
    title: 'Operating Systems',
    subject: 'Operating Systems',
    topic: 'Operating Systems',
    folder: 'Samples',
    questions: [
      choice('os1', 'mcq', 'Operating Systems', 'easy', 'Round-robin scheduling is:', ['Non-preemptive and priority based', 'Preemptive with a fixed time slice', 'Shortest job first without preemption', 'A page replacement policy'], 1, 'Ready processes take turns on the CPU for a quantum, and a running process is preempted when the quantum expires.', { time: 15 }),
      choice('os2', 'mcq', 'Operating Systems', 'medium', 'Thrashing happens when:', ['The CPU queue is empty', 'The system spends most of its time paging instead of doing useful work', 'A deadlock is broken by killing a process', 'The disk scheduler uses SCAN'], 1, 'When the working set does not fit in memory, the OS keeps swapping pages and throughput collapses.', { time: 20 }),
      choice('os3', 'mcq', 'Operating Systems', 'medium', 'Which condition is NOT required for deadlock?', ['Mutual exclusion', 'Hold and wait', 'Preemption of every lock', 'Circular wait'], 2, 'The four Coffman conditions are mutual exclusion, hold and wait, no preemption, and circular wait. Preemption prevents deadlock.', { time: 25 }),
      choice('os4', 'mcq', 'Operating Systems', 'hard', 'Belady’s anomaly shows that for FIFO, adding more frames can:', ['Never change the fault count', 'Increase the number of page faults for some reference strings', 'Eliminate internal fragmentation', 'Turn FIFO into LRU'], 1, 'FIFO is not a stack algorithm. Some reference strings fault more often with more frames.', { time: 25 }),
      choice('os5', 'mcq', 'Operating Systems', 'medium', 'A context switch saves and restores mainly:', ['Source code of the process', 'CPU registers and process control state', 'The entire file system cache', 'Only the program counter of the kernel'], 1, 'The scheduler must preserve registers, stack pointer, and bookkeeping so the process can resume correctly.', { time: 15 }),
    ],
  },
  {
    title: 'Computer Networks',
    subject: 'Computer Networks',
    topic: 'Computer Networks',
    folder: 'Samples',
    questions: [
      choice('cn1', 'mcq', 'Computer Networks', 'easy', 'Which layer of the TCP/IP model is responsible for process-to-process delivery?', ['Link', 'Internet', 'Transport', 'Physical'], 2, 'TCP and UDP deliver data to a specific process using port numbers. IP delivers between hosts.', { time: 15 }),
      choice('cn2', 'mcq', 'Computer Networks', 'medium', 'TCP provides which guarantee that UDP does not?', ['Lower header size', 'Reliable, ordered byte-stream delivery', 'Multicast by default', 'No connection state'], 1, 'TCP retransmits lost segments and orders bytes. UDP is best-effort datagram delivery.', { time: 15 }),
      choice('cn3', 'mcq', 'Computer Networks', 'medium', 'What does the TCP three-way handshake establish before data?', ['A DNS cache entry', 'Synchronized sequence numbers and a connection', 'A TLS certificate', 'A routing table'], 0, 'Wait, the correct option is the second one. SYN, SYN-ACK, and ACK synchronize sequence numbers so both sides can track the byte stream.', { time: 20 }),
      choice('cn4', 'mcq', 'Computer Networks', 'hard', 'Slow start in TCP grows the congestion window:', ['Linearly from the first ACK', 'Exponentially until a threshold or loss', 'Only after three duplicate ACKs', 'By the advertised window of the receiver alone'], 1, 'Each ACK during slow start increases cwnd by one segment, which doubles cwnd every RTT until ssthresh or loss.', { time: 25 }),
      choice('cn5', 'mcq', 'Computer Networks', 'easy', 'DNS primarily resolves:', ['MAC addresses to ports', 'Hostnames to IP addresses', 'IP addresses to process ids', 'Certificates to private keys'], 1, 'The Domain Name System maps names such as example.com to resource records, most commonly IP addresses.', { time: 12 }),
    ],
  },
  {
    title: 'OOP Interview Drill',
    subject: 'OOP',
    topic: 'OOP',
    folder: 'Samples',
    questions: [
      choice('oop1', 'mcq', 'OOP', 'easy', 'Encapsulation means:', ['A class can have many methods with the same name', 'Hiding internal state and exposing a controlled interface', 'A subclass replaces a parent method', 'Objects are stored on the stack'], 1, 'Encapsulation keeps representation private so callers depend on behavior, not on the fields themselves.', { time: 15 }),
      choice('oop2', 'mcq', 'OOP', 'medium', 'Which statement best describes polymorphism?', ['A function cannot call itself', 'The same call can invoke different implementations depending on the object', 'Every field must be public', 'Inheritance is forbidden'], 1, 'Subtype polymorphism lets client code call a method without knowing which override will run.', { time: 20 }),
      choice('oop3', 'mcq', 'OOP', 'medium', 'Composition is often preferred over inheritance when:', ['You want to reuse behavior without exposing the parent’s entire interface', 'You need protected fields', 'The language has no interfaces', 'You want tighter coupling'], 0, 'Composition lets an object use another object while keeping a smaller, more stable public API.', { time: 25 }),
      choice('oop4', 'mcq', 'OOP', 'hard', 'Liskov Substitution is violated when a subclass:', ['Adds a new helper method', 'Strengthens preconditions so callers of the parent type break', 'Keeps the same constructor arguments', 'Overrides toString'], 1, 'Callers using the parent type must still be correct when given the subclass. Stricter preconditions break that promise.', { time: 30 }),
      choice('oop5', 'debug', 'OOP', 'medium', 'This equals implementation is used as a hash map key. What is wrong?', ['hashCode must agree with equals', 'The class cannot be public', 'equals cannot read fields', 'Objects cannot be keys'], 0, 'Equal objects must have the same hash code. Comparing only id in equals while hashing name puts equal keys in different buckets.', { code: 'class User {\n  String name; int id;\n  public boolean equals(Object o) {\n    return o instanceof User && id == ((User) o).id;\n  }\n  public int hashCode() { return name.hashCode(); }\n}', time: 30 }),
    ],
  },
  {
    title: 'System Design Basics',
    subject: 'System Design',
    topic: 'System Design',
    folder: 'Samples',
    questions: [
      choice('sd1', 'scenario', 'System Design', 'medium', 'A read-heavy profile service is slowing down the primary database. What is the usual first step?', ['Shard writes by user id immediately', 'Add a cache for hot profiles and measure the hit rate', 'Replace SQL with a blockchain', 'Disable indexes to speed writes'], 1, 'Caching popular reads removes load from the primary. Sharding is a later step once a cache and read replicas are not enough.', { time: 25 }),
      choice('sd2', 'mcq', 'System Design', 'medium', 'A load balancer in front of stateless API servers mainly gives you:', ['Horizontal scaling and failure isolation of instances', 'Stronger SQL isolation', 'Exactly-once message delivery', 'Automatic schema migration'], 0, 'Stateless servers can be added or removed because any instance can serve any request. Session data lives in a shared store if needed.', { time: 20 }),
      choice('sd3', 'mcq', 'System Design', 'hard', 'Why introduce a queue between an API and a thumbnail worker?', ['To make the HTTP request slower', 'To absorb bursts and let image work finish asynchronously', 'To replace the database', 'To avoid needing retries'], 1, 'The API can acknowledge the upload quickly, and workers drain the queue at a sustainable rate. Failures can be retried from the queue.', { time: 25 }),
      choice('sd4', 'mcq', 'System Design', 'medium', 'Idempotency keys on payment requests exist to:', ['Speed up hashing', 'Let a safe retry avoid charging twice', 'Encrypt the card number', 'Replace authentication'], 1, 'If the client times out and retries with the same key, the server returns the original result instead of creating a second charge.', { time: 20 }),
      choice('sd5', 'mcq', 'System Design', 'hard', 'CAP, in practical distributed databases, is usually a tradeoff between:', ['Consistency and availability during a network partition', 'CPU and GPU pricing', 'Latency and encryption only', 'SQL and backups'], 0, 'When messages are lost between replicas, a system must choose whether to serve possibly stale data or reject requests.', { time: 25 }),
    ],
  },
  {
    title: 'Machine Learning Basics',
    subject: 'Machine Learning',
    topic: 'Machine Learning',
    folder: 'Samples',
    questions: [
      choice('ml1', 'mcq', 'Machine Learning', 'easy', 'Overfitting means the model:', ['Performs well on training data but poorly on new data', 'Is too small to memorize the training set', 'Has no loss function', 'Always has high bias and low variance'], 0, 'The model has fit noise in the training set. Regularization, more data, or a simpler model are typical remedies.', { time: 15 }),
      choice('ml2', 'mcq', 'Machine Learning', 'medium', 'Precision is:', ['True positives divided by predicted positives', 'True positives divided by actual positives', 'True negatives divided by everything', 'Accuracy on the training fold only'], 0, 'Precision asks how many predicted positives were right. Recall asks how many actual positives were found.', { time: 20 }),
      choice('ml3', 'mcq', 'Machine Learning', 'medium', 'Why split off a test set that is never used for model selection?', ['To increase training accuracy', 'So the final score is an unbiased estimate on unseen data', 'Because gradient descent requires three copies', 'To balance the classes automatically'], 1, 'If you tune on the test set, the score becomes optimistic. Validation is for tuning; the test set is touched at the end.', { time: 20 }),
      choice('ml4', 'mcq', 'Machine Learning', 'hard', 'A high learning rate in gradient descent often causes:', ['Updates that diverge or oscillate past the minimum', 'Guaranteed convergence in one step', 'A smaller model file', 'Perfect calibration'], 0, 'Steps that are too large overshoot the valley. A smaller rate is slower but more stable.', { time: 20 }),
      choice('ml5', 'mcq', 'Machine Learning', 'medium', 'For a heavily imbalanced fraud dataset, accuracy alone is a weak metric because:', ['A model that always predicts “not fraud” can still score very high', 'Accuracy cannot be computed on floats', 'ROC curves require balanced data', 'Precision is undefined for classifiers'], 0, 'If 99% of rows are legitimate, predicting the majority class looks accurate while catching no fraud. Use recall, precision, or PR AUC.', { time: 25 }),
    ],
  },
  {
    title: 'Placement Aptitude',
    subject: 'Aptitude',
    topic: 'Aptitude',
    folder: 'Samples',
    questions: [
      choice('ap1', 'aptitude', 'Aptitude', 'easy', 'What is 15% of 200?', ['25', '30', '35', '40'], 1, '15% is 0.15. 0.15 × 200 = 30.', { time: 12 }),
      fill('ap2', 'Aptitude', 'easy', 'A train travels 120 km in 2 hours. Its average speed in km/h is ____.', ['60', '60 km/h', '60km/h'], 'Speed = distance / time = 120 / 2 = 60 km/h.', 15),
      choice('ap3', 'aptitude', 'Aptitude', 'medium', 'If the ratio of A to B is 2:3 and B is 12, what is A?', ['6', '8', '9', '18'], 1, '2/3 = A/12, so A = 8.', { time: 20 }),
      choice('ap4', 'aptitude', 'Aptitude', 'medium', 'A fair coin is flipped twice. Probability of exactly one head?', ['1/4', '1/2', '3/4', '1/3'], 1, 'The outcomes are HH, HT, TH, TT. Two of the four have exactly one head.', { time: 20 }),
      choice('ap5', 'aptitude', 'Aptitude', 'hard', 'Simple interest on ₹1000 at 10% per year for 2 years is:', ['₹100', '₹200', '₹210', '₹1200'], 1, 'Simple interest = P × R × T = 1000 × 0.10 × 2 = 200. Compound interest would be 210.', { time: 20 }),
    ],
  },
  {
    title: 'Bug Hunter Drills',
    subject: 'Debugging',
    topic: 'Debugging',
    folder: 'Samples',
    questions: [
      choice('bg1', 'debug', 'Debugging', 'easy', 'Why does avg([]) crash?', ['The loop never runs, so total stays undefined', 'Dividing by len(nums) is a zero-division when nums is empty', 'append is missing', 'print cannot display floats'], 1, 'The accumulator is fine. An empty list makes len(nums) zero, so the return divides by zero. Guard the empty case.', { code: 'def avg(nums):\n    total = 0\n    for n in nums:\n        total += n\n    return total / len(nums)', time: 20 }),
      choice('bg2', 'debug', 'Debugging', 'medium', 'What is the bug in this factorial?', ['The recursive call uses n + 1', 'The base case returns 0, so every result becomes 0', 'Python cannot multiply integers', 'The function name is reserved'], 1, '0! is 1, and the base case must return 1. Returning 0 multiplies the whole product by zero.', { code: 'def factorial(n):\n    if n == 0:\n        return 0\n    return n * factorial(n - 1)', time: 20 }),
      choice('bg3', 'debug', 'Debugging', 'medium', 'This SQL is meant to count orders per customer, including customers with none. What is wrong?', ['GROUP BY is illegal with COUNT', 'The join drops customers who have no orders', 'WHERE cannot compare ids', 'AS is not valid'], 1, 'An inner join removes customers with no matching order. Use a left join, then count the order id so nulls are not counted.', { code: 'SELECT c.id, COUNT(*)\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.id;', time: 30 }),
      choice('bg4', 'debug', 'Debugging', 'hard', 'This loop should print each index. What goes wrong in JavaScript?', ['var is block scoped, so this cannot run', 'There is a single function-scoped i, so every timeout prints 3', 'setTimeout cannot be used in a loop', 'Arrays have no length'], 1, 'var is function scoped. Each callback reads the same i after the loop has finished at 3. let would give each iteration its own binding.', { code: 'for (var i = 0; i < 3; i++) {\n  setTimeout(() => console.log(i), 0)\n}', time: 25 }),
      choice('bg5', 'debug', 'Debugging', 'medium', 'This binary search never returns on some inputs. Why?', ['The array must be unsorted', 'mid is biased, and the bounds never move when high and low are adjacent', 'Recursion is required for binary search', 'Integer overflow is impossible to avoid'], 1, 'Using (low + high) / 2 is fine here, but setting low = mid or high = mid without excluding mid can repeat the same range forever. Move the bound past mid.', { code: 'int low = 0, high = n - 1;\nwhile (low < high) {\n  int mid = (low + high) / 2;\n  if (a[mid] < target) low = mid;\n  else high = mid;\n}', time: 30 }),
    ],
  },
]

// Fix CN question 3 — I accidentally wrote the explanation as if index 0 were wrong
// while marking index 0. The options are rewritten below by patching after export.
SAMPLE_QUIZZES[5].questions[2] = choice(
  'cn3',
  'mcq',
  'Computer Networks',
  'medium',
  'What does the TCP three-way handshake establish before application data?',
  ['A DNS cache entry', 'Synchronized sequence numbers and a connection', 'A TLS certificate', 'A routing table'],
  1,
  'SYN, SYN-ACK, and ACK synchronize sequence numbers so both sides can track the byte stream. TLS and DNS are separate mechanisms.',
  { time: 20 },
)
