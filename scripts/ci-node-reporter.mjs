import path from 'node:path';

// Keep the normal spec reporter on stdout. Only completed test cases belong in the inventory.
export default async function* report(events) {
  for await (const { type, data } of events) {
    if (!['test:pass', 'test:fail'].includes(type) || data.details.type === 'suite') continue;
    const failure = data.details.error?.failureType;
    if (failure === 'subtestsFailed') continue;
    const status = data.skip || data.todo ? 'skipped'
      : failure === 'testTimeoutFailure' ? 'timed out'
      : failure === 'cancelledByParent' ? 'cancelled'
      : type === 'test:fail' ? 'failed' : 'passed';
    yield JSON.stringify({
      title: data.name, file: path.relative(process.cwd(), data.file).replaceAll('\\', '/'),
      line: data.line, status, duration: data.details.duration_ms,
    }) + '\n';
  }
}
