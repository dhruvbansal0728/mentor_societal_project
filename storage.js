const key = 'mentorlink-v1'

function localDate(offset = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-')
}

function monday() {
  return localDate(-((new Date().getDay() + 6) % 7))
}

function initialData() {
  return {topic: 0, skill: topics[0][1], mentor: null, history: []}
}

function sampleData() {
  return {
    sample: true, topic: 1, skill: 'Interview skills', mentor: 2, history: [],
    goal: {
      title: 'Prepare for my first mock interview', target: localDate(14),
      tasks: ['Draft a self-introduction', 'Practise two answers', 'Complete a mock interview']
        .map((label, index) => ({label, done: index === 0})),
      sessions: [{date: localDate(-8), advice: 'Start with a project you enjoyed.',
        action: 'Practise a 60-second introduction', next: localDate(-1)}],
      ratings: [{date: localDate(-8), score: 2}]
    }
  }
}

let storageError = false
function readData() {
  try {
    return JSON.parse(localStorage.getItem(key)) || initialData()
  } catch {
    storageError = true
    return initialData()
  }
}

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    storageError = false
  } catch {
    storageError = true
  }
}
