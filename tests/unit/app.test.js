const request = require('supertest');
const app = require('../../src/index');

describe('Billing Infrastructure API', () => {
  describe('Health Check', () => {
    it('should return healthy status', async () => {
      const response = await request(app).get('/health');
      
      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('status');
      expect(response.body.status).toEqual('healthy');
    });
  });

  describe('API Version 1', () => {
    it('should return test endpoint response', async () => {
      const response = await request(app).get('/api/v1/test');
      
      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('message');
      expect(response.body.message).toEqual('Kilo Code Billing API v1 is running');
    });
  });

  describe('404 Handling', () => {
    it('should return 404 for non-existent endpoints', async () => {
      const response = await request(app).get('/nonexistent');
      
      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
    });
  });
});
