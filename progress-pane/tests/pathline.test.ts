import { expect, test } from 'claude-code/testing'

import { shortPath } from '../hooks/pathline'

test('home becomes ~ and a path that fits is kept', async () => {
  expect(shortPath('/home/u/work/app', '/home/u', 40)).toBe('~/work/app')
  expect(shortPath('/home/u', '/home/u', 40)).toBe('~')
  expect(shortPath('/srv/app', '/home/u', 40)).toBe('/srv/app')
  expect(shortPath('/home/user2/app', '/home/u', 40)).toBe('/home/user2/app')
})

test('a long path keeps its last folders', async () => {
  expect(shortPath('/home/u/a/b/c/d/e/project', '/home/u', 16)).toBe('~/…/d/e/project')
  expect(shortPath('/srv/a/b/c/d/e/project', '/home/u', 14)).toBe('/…/d/e/project')
  expect(shortPath('/srv/a/b/c/d/e/project', '/home/u', 13)).toBe('/…/e/project')
})

test('windows paths', async () => {
  expect(shortPath('C:\\Users\\u\\code\\app', 'C:\\Users\\u', 40)).toBe('~\\code\\app')
  expect(shortPath('D:\\work\\a\\b\\c\\project', 'C:\\Users\\u', 15)).toBe('D:\\…\\c\\project')
})

test('a folder longer than the width is cut', async () => {
  const p = shortPath('/home/u/' + 'x'.repeat(50), '/home/u', 20)
  expect(p.length).toBe(20)
  expect(p.endsWith('…')).toBe(true)
})

test('never wider than asked', async () => {
  const paths = ['/home/u/a/b/c/d/e/project', 'C:\\Users\\u\\some folder\\deeper\\and deeper\\app', '/x', '/home/u/' + 'y'.repeat(80)]
  for (const p of paths) for (let w = 1; w <= 40; w++) expect([...shortPath(p, '/home/u', w)].length <= w).toBe(true)
})
