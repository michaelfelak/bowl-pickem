/**
 * API endpoint constants
 */
import { environment } from '../../../environments/environment';

export const API_CONSTANTS = {
  AUTH_API_URL: environment.authApiUrl,
  USER_API_URL: `${environment.bowlApiUrl}user`,
  BOWL_API_URL: environment.bowlApiUrl,
};
