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
      sessions: [
        {date:localDate(-14), advice:'Introduce yourself through a project you enjoyed.',
          action:'Write a short introduction', next:localDate(-7), result:'Done',
          note:'I wrote a draft about our college project.'},
        {date: localDate(-7), advice: 'Time yourself and ask a friend for feedback.',
          action: 'Practise a 60-second introduction', next: localDate(0)}],
      ratings: [{date:localDate(-14), score:2}, {date:localDate(-7), score:3}]
    }
  }
}

let storageError = false
function readData(demo = location.hash === '#demo') {
  try {
    if (demo) {
      const saved = JSON.parse(sessionStorage.getItem(key))
      return saved?.sample ? saved : sampleData()
    }
    const saved = JSON.parse(localStorage.getItem(key))
    // Keep older sample entries accessible without mixing them into a new plan.
    if (saved?.sample) {
      saved.legacySample = true
      saved.sample = false
    }
    return saved || initialData()
  } catch {
    storageError = true
    return demo ? sampleData() : initialData()
  }
}

function save(plan = state) {
  try {
    const storage = plan.sample ? sessionStorage : localStorage
    storage.setItem(key, JSON.stringify(plan))
    storageError = false
  } catch {
    storageError = true
  }
}
