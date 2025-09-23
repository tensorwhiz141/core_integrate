/**
 * Indigenous NLP Composer Module (JavaScript)
 * 
 * Implements template + n-gram + lightweight model pipeline for KB-grounded responses.
 */

class NLPComposer {
    constructor(retrievalClient) {
        this.retrieval = retrievalClient;
    }

    // Determine if query is fact-based using simple keyword matching
    _isFactQuery(query) {
        const factIndicators = ['what', 'when', 'where', 'who', 'how many', 'define', 'explain'];
        return factIndicators.some(indicator => 
            query.toLowerCase().includes(indicator)
        );
    }

    // Generate response using templates based on document content
    _applyTemplateResponse(query, documents) {
        if (!documents || documents.length === 0) {
            return {
                final_text: "I couldn't find relevant information to answer your question.",
                citations: [],
                grounded: false
            };
        }
        
        // For fact-type queries, directly use citation text
        const topDoc = documents[0]; // Assume most relevant
        const citationText = topDoc.text?.trim() || '';
        const source = topDoc.source || 'unknown';

        let finalText;
        if (this._isFactQuery(query)) {
            finalText = `Based on available information: ${citationText}`;
        } else {
            // Use a generic template for non-fact queries
            finalText = `Regarding your query about '${query}', the knowledge base suggests: ${citationText.substring(0, 200)}...`;
        }

        return {
            final_text: finalText,
            citations: [{ text: citationText, source }],
            grounded: true
        };
    }
    
    // Generate n-grams from text
    _getNgrams(text, n = 3) {
        const words = text.toLowerCase().match(/\w+/g) || [];
        return Array.from(
            { length: Math.max(0, words.length - n + 1) },
            (_, i) => words.slice(i, i + n).join(' ')
        );
    }
    
    // Compute Jaccard similarity between two n-gram lists
    _computeSimilarity(ng1, ng2) {
        const set1 = new Set(ng1);
        const set2 = new Set(ng2);
        const intersection = [...set1].filter(x => set2.has(x)).length;
        const union = new Set([...set1, ...set2]).size;
        return union === 0 ? 0 : intersection / union;
    }
    
    // Use n-gram similarity to generate a fallback response
    _generateNgramResponse(query, documents) {
        if (!documents || documents.length === 0) {
            return {
                final_text: "No supporting documents found for response generation.",
                citations: [],
                grounded: false
            };
        }
        
        const queryNgrams = this._getNgrams(query);
        const bestMatch = documents.reduce((best, doc) => {
            const docNgrams = this._getNgrams(doc.text || '');
            const similarity = this._computeSimilarity(queryNgrams, docNgrams);
            return similarity > best.similarity ? { doc, similarity } : best;
        }, { similarity: -1 });
        
        if (bestMatch.similarity <= 0) {
            return {
                final_text: `No relevant context found for your query: ${query.substring(0, 50)}...`,
                citations: [],
                grounded: false
            };
        }
        
        const { text: bestText, source = 'unknown' } = bestMatch.doc;
        const finalText = `Based on similar context: ${bestText.substring(0, 150)}...`;
        
        return {
            final_text: finalText,
            citations: [{ text: bestText, source }],
            grounded: true
        };
    }

    // Apply lightweight model to enhance fluency (mock)
    _enhanceWithModel(text) {
        // In a real implementation, this would call a small GRU or DistilBERT-lite
        return text.trim().replace(/\s+/g, ' '); // Basic cleanup
    }

    // Main pipeline: retrieve → template → n-gram → model → final response
    async composeResponse(query) {
        if (!query || typeof query !== 'string') {
            return {
                final_text: "Query is required and must be a string.",
                citations: [],
                grounded: false,
                audio_url: null
            };
        }

        let result;

        // Step 1: Retrieve documents from KB
        const documents = await this.retrieval.retrieve(query);
        
        // Step 2: Try template-based response first
        result = this._applyTemplateResponse(query, documents);
        if (result.grounded) {
            result.final_text = this._enhanceWithModel(result.final_text);
            return result;
        }
        
        // Step 3: If not grounded, fallback to n-gram method
        result = this._generateNgramResponse(query, documents);
        if (result.grounded) {
            result.final_text = this._enhanceWithModel(result.final_text);
            return result;
        }
        
        // Final fallback
        result.final_text = this._enhanceWithModel(result.final_text);
        return result;
    }
}

module.exports = NLPComposer;
