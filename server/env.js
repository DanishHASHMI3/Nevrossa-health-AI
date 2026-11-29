/**
 * Loaded first by server/index.js so that every other module sees process.env
 * values at import time (users.js seeds its demo account from env on evaluation).
 */

import dotenv from 'dotenv';

dotenv.config();
