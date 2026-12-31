import { GoogleGenAI } from '@google/genai';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function classifyWasteWithGemini(input: {
  imageBase64?: string;
  mimeType?: string;
  description?: string;
}) {
  const ai = getGeminiClient();

  const contentBlocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (input.imageBase64 && input.mimeType) {
    contentBlocks.push({
      type: 'image',
      mime_type: input.mimeType,
      data: input.imageBase64,
    });
  }

  contentBlocks.push({
    type: 'text',
    text: `Inspect this industrial heat-treatment waste submission${input.description ? ` (Operator note: ${input.description})` : ''}. Classify it into one of: "Spent Quench Oil & Tank Sludge", "Ferrous Shot-Blast Mill Scale", "Alloy Steel Grinding Swarf", "Spent Refractory Brick", or "Oily Cotton & Filter Waste". Return confidence (0-1), hazard classification, and brief engineering handling notes.`,
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: contentBlocks,
    system_instruction:
      'You are an industrial waste computer-vision classifier for MIDC heat-treatment plants. Be accurate, practical, and safety-focused.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          wasteType: { type: 'string' },
          confidence: { type: 'number' },
          hazardClass: { type: 'string' },
          visionNotes: { type: 'string' },
        },
        required: ['wasteType', 'confidence', 'hazardClass', 'visionNotes'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Gemini vision classifier returned an empty response.');
  }
  return JSON.parse(raw) as {
    wasteType: string;
    confidence: number;
    hazardClass: string;
    visionNotes: string;
  };
}

export async function answerSopWithGemini(input: {
  question: string;
  sops: { docCode: string; title: string; version: string; content: string }[];
  livePlantContext: string;
}) {
  const ai = getGeminiClient();

  const sopContext = input.sops
    .map((s) => `[${s.docCode} | ${s.title} (${s.version})]\n${s.content}`)
    .join('\n\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Approved Factory SOPs:\n${sopContext}\n\nLive Plant Snapshot:\n${input.livePlantContext}\n\nOperator Question:\n${input.question}`,
    system_instruction:
      'You are the Udyog Sarathi Industrial GenAI Assistant. Answer strictly using the provided Approved Factory SOPs and Live Plant Snapshot. Always cite the exact SOP code(s) (e.g., SOP-HT-001). Never invent safety thresholds or bypass human approval workflows.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          answer: { type: 'string' },
          citedDocs: { type: 'array', items: { type: 'string' } },
          recommendedAction: { type: 'string' },
        },
        required: ['answer', 'citedDocs', 'recommendedAction'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Gemini SOP assistant returned an empty response.');
  }
  return JSON.parse(raw) as {
    answer: string;
    citedDocs: string[];
    recommendedAction: string;
  };
}

export async function explainQualityOrCapaWithGemini(input: {
  topic: 'quality' | 'capa';
  payload: Record<string, unknown>;
}) {
  const ai = getGeminiClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Analyze this ${input.topic} engineering record:\n${JSON.stringify(input.payload, null, 2)}`,
    system_instruction:
      'You are a Senior Metallurgical Quality & Reliability Engineer at a MIDC heat-treatment facility. Provide concise, evidence-based root-cause reasoning and actionable next steps for human review.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          rootCauseDrivers: { type: 'array', items: { type: 'string' } },
          recommendedHumanAction: { type: 'string' },
        },
        required: ['summary', 'rootCauseDrivers', 'recommendedHumanAction'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Gemini engineering advisor returned an empty response.');
  }
  return JSON.parse(raw) as {
    summary: string;
    rootCauseDrivers: string[];
    recommendedHumanAction: string;
  };
}
