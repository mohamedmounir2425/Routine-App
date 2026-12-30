import {
  buildDurationSuggestions,
  formatDurationLabel,
  parseDurationInput,
} from './workDuration';

export function runWorkDurationTests() {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // formatDurationLabel
  check('workDuration: formats 30 as 30m', formatDurationLabel(30) === '30m');
  check('workDuration: formats 90 as 1h 30m', formatDurationLabel(90) === '1h 30m');
  check('workDuration: formats 480 as 1d', formatDurationLabel(480) === '1d');

  // parseDurationInput
  check('workDuration: parses 30m', parseDurationInput('30m') === 30);
  check('workDuration: parses 1.5h as 90', parseDurationInput('1.5h') === 90);
  check('workDuration: parses 1h 30m as 90', parseDurationInput('1h 30m') === 90);
  check('workDuration: parses 1:45 as 105', parseDurationInput('1:45') === 105);
  check('workDuration: parses 2d as 960', parseDurationInput('2d') === 960);
  check('workDuration: bare number returns null for explicit parser', parseDurationInput('30') === null);

  // buildDurationSuggestions
  const emptySug = buildDurationSuggestions('');
  check('workDuration: empty query returns quick presets', emptySug.length >= 6 && emptySug[0].minutes === 15);

  const nineSug = buildDurationSuggestions('9');
  check(
    'workDuration: typing "9" suggests 9m and 9h',
    nineSug.some((s) => s.minutes === 9 && s.label === '9m') &&
      nineSug.some((s) => s.minutes === 540 && s.label === '9h')
  );

  const thirtySug = buildDurationSuggestions('30');
  check(
    'workDuration: typing "30" defaults to 30m first',
    thirtySug[0]?.minutes === 30 && thirtySug[0]?.label === '30m'
  );

  const decSug = buildDurationSuggestions('1.5');
  check('workDuration: typing "1.5" suggests 1h 30m', decSug[0]?.minutes === 90 && decSug[0]?.label === '1h 30m');

  const compoundSug = buildDurationSuggestions('2h 15m');
  check('workDuration: compound "2h 15m" suggests 135m', compoundSug.length === 1 && compoundSug[0].minutes === 135);

  const zeroSug = buildDurationSuggestions('0');
  check('workDuration: typing "0" returns empty suggestions', zeroSug.length === 0);

  check('workDuration: parses Arabic "2 ساعة" as 120', parseDurationInput('2 ساعة') === 120);
  check('workDuration: parses Arabic "30 دقيقة" as 30', parseDurationInput('30 دقيقة') === 30);
  check('workDuration: parses Arabic "1 يوم" as 480', parseDurationInput('1 يوم') === 480);

  return results;
}
