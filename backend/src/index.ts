import { app } from './app';
import { config } from './config';
import { startReminderScheduler } from './services/reminders';

app.listen(config.port, () => {
  console.log(`Renttrust API listening on :${config.port}`);
  startReminderScheduler();
});
