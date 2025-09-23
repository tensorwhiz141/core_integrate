const express = require('express');
const router = express.Router();

// Import NLP Composer
const { QdrantRetriever } = require('../../composer/retriever');
const NLPComposer = require('../../composer/index');

// Initialize clients
const retriever = new QdrantRetriever();
const composer = new NLPComposer(retriever);

/**
 * POST /compose
 * 
 * Takes a query and returns a composed response with citations.
 * 
 * Request Body: { query: string }
 * Response: { final_text, citations, grounded }
 */
router.post('/compose', async (req, res) => {
    const { query } = req.body;

    if (!query || typeof query !== 'string') {
        return res.status(400).json({
            error: 'Query is required and must be a string'
        });
    }

    try {
        console.log(`[Compose Route] Received query: ${query}`);
        const response = await composer.composeResponse(query);
        console.log(`[Compose Route] Generated response:`, response);
        return res.json(response);
    } catch (error) {
        console.error('[Compose Route] Composition error:', error);
        return res.status(500).json({
            error: 'Failed to generate response',
            details: error.message
        });
    }
});

module.exports = router;