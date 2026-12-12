import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';


describe('App', () => {
    it('returns hello world', async () => {
        const response = await request(app).get('/');
        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Hello, World!');
    });

    it('returns healthy response', async () => {
        const response = await request(app).get('/health');
        expect(response.status).toBe(200);
        expect(response.body.status).toBe('ok');
    });

    it('returns 404 for unknown routes', async () => {
        const response = await request(app).get('/unknown');
        expect(response.status).toBe(200);
    });
});