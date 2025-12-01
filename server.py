from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException, Query
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import shutil
from PyPDF2 import PdfReader
import asyncio

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'pdf_manager')]

# Uploads directory
UPLOADS_DIR = ROOT_DIR / 'uploads'
UPLOADS_DIR.mkdir(exist_ok=True)

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Models
class Category(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    color: str = "#3B82F6"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class CategoryCreate(BaseModel):
    name: str
    color: str = "#3B82F6"

class Annotation(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    pdf_id: str
    page: int
    type: str  # highlight, note
    content: str
    position: dict = {}
    color: str = "#FFEB3B"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AnnotationCreate(BaseModel):
    pdf_id: str
    page: int
    type: str
    content: str
    position: dict = {}
    color: str = "#FFEB3B"

class PDFDocument(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    original_filename: str
    file_path: str
    category_id: Optional[str] = None
    extracted_text: str = ""
    page_count: int = 0
    file_size: int = 0
    is_extracted: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SearchResult(BaseModel):
    pdf_id: str
    pdf_name: str
    matches: List[dict]
    total_matches: int

# Helper functions
def serialize_doc(doc: dict) -> dict:
    """Serialize MongoDB document for JSON response"""
    if doc.get('created_at') and isinstance(doc['created_at'], str):
        doc['created_at'] = datetime.fromisoformat(doc['created_at'].replace('Z', '+00:00'))
    return doc

async def extract_text_with_ai(file_path: str) -> str:
    """Extract text from PDF using Gemini AI"""
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage, FileContentWithMimeType
        
        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            logger.error("EMERGENT_LLM_KEY not found")
            return extract_text_basic(file_path)
        
        chat = LlmChat(
            api_key=api_key,
            session_id=f"pdf-extract-{uuid.uuid4()}",
            system_message="Tu es un assistant spécialisé dans l'extraction de texte de documents PDF. Extrais tout le texte du document de manière fidèle et structurée. Retourne uniquement le texte extrait sans commentaires."
        ).with_model("gemini", "gemini-2.5-flash")
        
        pdf_file = FileContentWithMimeType(
            file_path=file_path,
            mime_type="application/pdf"
        )
        
        user_message = UserMessage(
            text="Extrais tout le texte de ce document PDF. Retourne uniquement le texte extrait, sans commentaires ni formatage supplémentaire.",
            file_contents=[pdf_file]
        )
        
        response = await chat.send_message(user_message)
        return response if response else ""
        
    except Exception as e:
        logger.error(f"AI extraction failed: {e}")
        return extract_text_basic(file_path)

def extract_text_basic(file_path: str) -> str:
    """Fallback: Extract text using PyPDF2"""
    try:
        reader = PdfReader(file_path)
        text = ""
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n\n"
        return text.strip()
    except Exception as e:
        logger.error(f"Basic extraction failed: {e}")
        return ""

# Category endpoints
@api_router.get("/categories", response_model=List[Category])
async def get_categories():
    categories = await db.categories.find({}, {"_id": 0}).to_list(100)
    return [serialize_doc(c) for c in categories]

@api_router.post("/categories", response_model=Category)
async def create_category(input: CategoryCreate):
    category = Category(**input.model_dump())
    doc = category.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.categories.insert_one(doc)
    return category

@api_router.put("/categories/{category_id}", response_model=Category)
async def update_category(category_id: str, input: CategoryCreate):
    result = await db.categories.update_one(
        {"id": category_id},
        {"$set": input.model_dump()}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Category not found")
    doc = await db.categories.find_one({"id": category_id}, {"_id": 0})
    return serialize_doc(doc)

@api_router.delete("/categories/{category_id}")
async def delete_category(category_id: str):
    result = await db.categories.delete_one({"id": category_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Category not found")
    # Remove category from PDFs
    await db.pdfs.update_many(
        {"category_id": category_id},
        {"$set": {"category_id": None}}
    )
    return {"message": "Category deleted"}

# PDF endpoints
@api_router.post("/pdfs/upload")
async def upload_pdf(file: UploadFile = File(...), category_id: Optional[str] = None):
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    
    pdf_id = str(uuid.uuid4())
    file_path = UPLOADS_DIR / f"{pdf_id}.pdf"
    
    # Save file
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Get file info
    file_size = os.path.getsize(file_path)
    
    # Get page count
    try:
        reader = PdfReader(str(file_path))
        page_count = len(reader.pages)
    except:
        page_count = 0
    
    # Create document
    pdf_doc = PDFDocument(
        id=pdf_id,
        name=file.filename.rsplit('.', 1)[0],
        original_filename=file.filename,
        file_path=str(file_path),
        category_id=category_id,
        page_count=page_count,
        file_size=file_size
    )
    
    doc = pdf_doc.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.pdfs.insert_one(doc)
    
    return pdf_doc

@api_router.get("/pdfs", response_model=List[PDFDocument])
async def get_pdfs(category_id: Optional[str] = None):
    query = {}
    if category_id:
        query["category_id"] = category_id
    pdfs = await db.pdfs.find(query, {"_id": 0}).to_list(1000)
    return [serialize_doc(p) for p in pdfs]

@api_router.get("/pdfs/{pdf_id}", response_model=PDFDocument)
async def get_pdf(pdf_id: str):
    pdf = await db.pdfs.find_one({"id": pdf_id}, {"_id": 0})
    if not pdf:
        raise HTTPException(status_code=404, detail="PDF not found")
    return serialize_doc(pdf)

@api_router.get("/pdfs/{pdf_id}/file")
async def get_pdf_file(pdf_id: str):
    pdf = await db.pdfs.find_one({"id": pdf_id}, {"_id": 0})
    if not pdf:
        raise HTTPException(status_code=404, detail="PDF not found")
    
    file_path = Path(pdf['file_path'])
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=pdf['original_filename']
    )

@api_router.post("/pdfs/{pdf_id}/extract")
async def extract_pdf_text(pdf_id: str):
    pdf = await db.pdfs.find_one({"id": pdf_id}, {"_id": 0})
    if not pdf:
        raise HTTPException(status_code=404, detail="PDF not found")
    
    # Extract text with AI
    extracted_text = await extract_text_with_ai(pdf['file_path'])
    
    # Update document
    await db.pdfs.update_one(
        {"id": pdf_id},
        {"$set": {"extracted_text": extracted_text, "is_extracted": True}}
    )
    
    return {"message": "Text extracted successfully", "text_length": len(extracted_text)}

@api_router.put("/pdfs/{pdf_id}")
async def update_pdf(pdf_id: str, name: str = None, category_id: str = None):
    update_data = {}
    if name is not None:
        update_data["name"] = name
    if category_id is not None:
        update_data["category_id"] = category_id if category_id else None
    
    if not update_data:
        raise HTTPException(status_code=400, detail="No update data provided")
    
    result = await db.pdfs.update_one(
        {"id": pdf_id},
        {"$set": update_data}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="PDF not found")
    
    pdf = await db.pdfs.find_one({"id": pdf_id}, {"_id": 0})
    return serialize_doc(pdf)

@api_router.delete("/pdfs/{pdf_id}")
async def delete_pdf(pdf_id: str):
    pdf = await db.pdfs.find_one({"id": pdf_id}, {"_id": 0})
    if not pdf:
        raise HTTPException(status_code=404, detail="PDF not found")
    
    # Delete file
    file_path = Path(pdf['file_path'])
    if file_path.exists():
        file_path.unlink()
    
    # Delete annotations
    await db.annotations.delete_many({"pdf_id": pdf_id})
    
    # Delete document
    await db.pdfs.delete_one({"id": pdf_id})
    
    return {"message": "PDF deleted"}

# Search endpoint
@api_router.get("/search")
async def search_pdfs(q: str = Query(..., min_length=1)):
    # Get all PDFs with extracted text
    pdfs = await db.pdfs.find({"is_extracted": True}, {"_id": 0}).to_list(1000)
    
    results = []
    search_term = q.lower()
    
    for pdf in pdfs:
        text = pdf.get('extracted_text', '').lower()
        if search_term in text:
            # Find all occurrences with context
            matches = []
            start = 0
            while True:
                pos = text.find(search_term, start)
                if pos == -1:
                    break
                
                # Get context (50 chars before and after)
                context_start = max(0, pos - 50)
                context_end = min(len(text), pos + len(search_term) + 50)
                context = text[context_start:context_end]
                
                matches.append({
                    "position": pos,
                    "context": f"...{context}..."
                })
                start = pos + 1
                
                if len(matches) >= 10:  # Limit matches per PDF
                    break
            
            if matches:
                results.append({
                    "pdf_id": pdf['id'],
                    "pdf_name": pdf['name'],
                    "matches": matches,
                    "total_matches": len(matches)
                })
    
    return results

# Annotation endpoints
@api_router.get("/annotations/{pdf_id}", response_model=List[Annotation])
async def get_annotations(pdf_id: str):
    annotations = await db.annotations.find({"pdf_id": pdf_id}, {"_id": 0}).to_list(1000)
    return [serialize_doc(a) for a in annotations]

@api_router.post("/annotations", response_model=Annotation)
async def create_annotation(input: AnnotationCreate):
    # Verify PDF exists
    pdf = await db.pdfs.find_one({"id": input.pdf_id})
    if not pdf:
        raise HTTPException(status_code=404, detail="PDF not found")
    
    annotation = Annotation(**input.model_dump())
    doc = annotation.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.annotations.insert_one(doc)
    return annotation

@api_router.delete("/annotations/{annotation_id}")
async def delete_annotation(annotation_id: str):
    result = await db.annotations.delete_one({"id": annotation_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Annotation not found")
    return {"message": "Annotation deleted"}

# Health check
@api_router.get("/")
async def root():
    return {"message": "PDF Manager API"}

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
