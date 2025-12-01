import { useState, useEffect, useCallback } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import { Toaster, toast } from "sonner";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Upload,
  Search,
  FolderOpen,
  FileText,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  Plus,
  X,
  Sparkles,
  Loader2,
  BookOpen,
  StickyNote,
  Highlighter,
  Edit3,
  FolderPlus
} from "lucide-react";

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Color palette for categories
const CATEGORY_COLORS = [
  "#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6",
  "#EC4899", "#06B6D4", "#84CC16", "#F97316", "#6366F1"
];

const Dashboard = () => {
  const [pdfs, setPdfs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedPdf, setSelectedPdf] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryColor, setNewCategoryColor] = useState(CATEGORY_COLORS[0]);
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [extractingId, setExtractingId] = useState(null);

  const fetchPdfs = useCallback(async () => {
    try {
      const url = selectedCategory ? `${API}/pdfs?category_id=${selectedCategory}` : `${API}/pdfs`;
      const response = await axios.get(url);
      setPdfs(response.data);
    } catch (error) {
      console.error("Error fetching PDFs:", error);
      toast.error("Erreur lors du chargement des PDFs");
    }
  }, [selectedCategory]);

  const fetchCategories = async () => {
    try {
      const response = await axios.get(`${API}/categories`);
      setCategories(response.data);
    } catch (error) {
      console.error("Error fetching categories:", error);
    }
  };

  useEffect(() => {
    fetchPdfs();
    fetchCategories();
  }, [fetchPdfs]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error("Seuls les fichiers PDF sont acceptés");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    if (selectedCategory) {
      formData.append("category_id", selectedCategory);
    }

    try {
      await axios.post(`${API}/pdfs/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      toast.success("PDF uploadé avec succès");
      fetchPdfs();
    } catch (error) {
      console.error("Upload error:", error);
      toast.error("Erreur lors de l'upload");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = async (pdfId) => {
    if (!window.confirm("Êtes-vous sûr de vouloir supprimer ce PDF ?")) return;
    try {
      await axios.delete(`${API}/pdfs/${pdfId}`);
      toast.success("PDF supprimé");
      fetchPdfs();
      if (selectedPdf?.id === pdfId) setSelectedPdf(null);
    } catch (error) {
      toast.error("Erreur lors de la suppression");
    }
  };

  const handleExtract = async (pdfId) => {
    setExtractingId(pdfId);
    try {
      await axios.post(`${API}/pdfs/${pdfId}/extract`);
      toast.success("Texte extrait avec succès");
      fetchPdfs();
    } catch (error) {
      toast.error("Erreur lors de l'extraction");
    } finally {
      setExtractingId(null);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const response = await axios.get(`${API}/search?q=${encodeURIComponent(searchQuery)}`);
      setSearchResults(response.data);
      if (response.data.length === 0) {
        toast.info("Aucun résultat trouvé");
      }
    } catch (error) {
      toast.error("Erreur lors de la recherche");
    } finally {
      setIsSearching(false);
    }
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) return;
    try {
      await axios.post(`${API}/categories`, {
        name: newCategoryName,
        color: newCategoryColor
      });
      toast.success("Catégorie créée");
      setNewCategoryName("");
      setShowCategoryDialog(false);
      fetchCategories();
    } catch (error) {
      toast.error("Erreur lors de la création");
    }
  };

  const handleDeleteCategory = async (categoryId) => {
    if (!window.confirm("Supprimer cette catégorie ?")) return;
    try {
      await axios.delete(`${API}/categories/${categoryId}`);
      toast.success("Catégorie supprimée");
      if (selectedCategory === categoryId) setSelectedCategory(null);
      fetchCategories();
      fetchPdfs();
    } catch (error) {
      toast.error("Erreur lors de la suppression");
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  const getCategoryColor = (categoryId) => {
    const cat = categories.find(c => c.id === categoryId);
    return cat?.color || "#6B7280";
  };

  const getCategoryName = (categoryId) => {
    const cat = categories.find(c => c.id === categoryId);
    return cat?.name || "Sans catégorie";
  };

  return (
    <div className="min-h-screen bg-slate-50" data-testid="dashboard">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-slate-900" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>PDF Manager</h1>
                <p className="text-xs text-slate-500">Gérez et recherchez vos documents</p>
              </div>
            </div>

            {/* Search Bar */}
            <div className="flex-1 max-w-xl mx-8">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  data-testid="search-input"
                  placeholder="Rechercher dans tous les PDFs..."
                  className="pl-10 pr-24 bg-slate-50 border-slate-200 focus:bg-white"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleSearch()}
                />
                <Button
                  data-testid="search-button"
                  size="sm"
                  className="absolute right-1 top-1/2 -translate-y-1/2 bg-teal-600 hover:bg-teal-700"
                  onClick={handleSearch}
                  disabled={isSearching}
                >
                  {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : "Rechercher"}
                </Button>
              </div>
            </div>

            {/* Upload Button */}
            <label data-testid="upload-button">
              <input
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={handleUpload}
                disabled={isUploading}
              />
              <Button asChild disabled={isUploading} className="bg-teal-600 hover:bg-teal-700 cursor-pointer">
                <span>
                  {isUploading ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4 mr-2" />
                  )}
                  Ajouter un PDF
                </span>
              </Button>
            </label>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-6">
        <div className="flex gap-6">
          {/* Sidebar - Categories */}
          <aside className="w-64 flex-shrink-0">
            <Card className="sticky top-24">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-slate-700">Catégories</CardTitle>
                  <Dialog open={showCategoryDialog} onOpenChange={setShowCategoryDialog}>
                    <DialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-7 w-7" data-testid="add-category-btn">
                        <FolderPlus className="w-4 h-4" />
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Nouvelle catégorie</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 pt-4">
                        <Input
                          data-testid="category-name-input"
                          placeholder="Nom de la catégorie"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                        />
                        <div className="flex gap-2 flex-wrap">
                          {CATEGORY_COLORS.map((color) => (
                            <button
                              key={color}
                              className={`w-8 h-8 rounded-full transition-transform ${newCategoryColor === color ? "ring-2 ring-offset-2 ring-slate-400 scale-110" : ""}`}
                              style={{ backgroundColor: color }}
                              onClick={() => setNewCategoryColor(color)}
                            />
                          ))}
                        </div>
                        <Button
                          data-testid="create-category-btn"
                          className="w-full bg-teal-600 hover:bg-teal-700"
                          onClick={handleCreateCategory}
                        >
                          Créer
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-1">
                  <button
                    data-testid="all-pdfs-filter"
                    onClick={() => setSelectedCategory(null)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                      selectedCategory === null
                        ? "bg-teal-50 text-teal-700"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <FolderOpen className="w-4 h-4" />
                    Tous les PDFs
                    <Badge variant="secondary" className="ml-auto text-xs">{pdfs.length}</Badge>
                  </button>
                  {categories.map((cat) => (
                    <div key={cat.id} className="group flex items-center">
                      <button
                        data-testid={`category-${cat.id}`}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                          selectedCategory === cat.id
                            ? "bg-teal-50 text-teal-700"
                            : "text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate">{cat.name}</span>
                      </button>
                      <button
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-50 rounded transition-opacity"
                      >
                        <X className="w-3 h-3 text-red-500" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </aside>

          {/* Main Content */}
          <main className="flex-1">
            {/* Search Results */}
            {searchResults.length > 0 && (
              <Card className="mb-6" data-testid="search-results">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium">
                      Résultats pour "{searchQuery}" ({searchResults.length} documents)
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSearchResults([]);
                        setSearchQuery("");
                      }}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {searchResults.map((result) => (
                      <div
                        key={result.pdf_id}
                        className="p-3 bg-slate-50 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
                        onClick={() => {
                          const pdf = pdfs.find(p => p.id === result.pdf_id);
                          if (pdf) setSelectedPdf(pdf);
                        }}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <FileText className="w-4 h-4 text-teal-600" />
                          <span className="font-medium text-slate-800">{result.pdf_name}</span>
                          <Badge variant="secondary" className="text-xs">
                            {result.total_matches} correspondance{result.total_matches > 1 ? "s" : ""}
                          </Badge>
                        </div>
                        {result.matches.slice(0, 2).map((match, idx) => (
                          <p key={idx} className="text-xs text-slate-500 mt-1 line-clamp-1">
                            {match.context}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* PDF Grid */}
            {pdfs.length === 0 ? (
              <Card className="border-dashed" data-testid="empty-state">
                <CardContent className="py-16 text-center">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-slate-100 flex items-center justify-center">
                    <FileText className="w-8 h-8 text-slate-400" />
                  </div>
                  <h3 className="text-lg font-medium text-slate-700 mb-2">Aucun PDF</h3>
                  <p className="text-sm text-slate-500 mb-4">Commencez par ajouter vos premiers documents</p>
                  <label>
                    <input
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      onChange={handleUpload}
                    />
                    <Button asChild className="bg-teal-600 hover:bg-teal-700 cursor-pointer">
                      <span>
                        <Upload className="w-4 h-4 mr-2" />
                        Ajouter un PDF
                      </span>
                    </Button>
                  </label>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="pdf-grid">
                {pdfs.map((pdf) => (
                  <Card
                    key={pdf.id}
                    data-testid={`pdf-card-${pdf.id}`}
                    className="group cursor-pointer hover:shadow-md transition-shadow"
                    onClick={() => setSelectedPdf(pdf)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-100 to-red-50 flex items-center justify-center flex-shrink-0">
                          <FileText className="w-6 h-6 text-red-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-medium text-slate-800 truncate">{pdf.name}</h3>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs text-slate-400">{pdf.page_count} pages</span>
                            <span className="text-xs text-slate-400">•</span>
                            <span className="text-xs text-slate-400">{formatFileSize(pdf.file_size)}</span>
                          </div>
                          {pdf.category_id && (
                            <Badge
                              className="mt-2 text-xs"
                              style={{ backgroundColor: getCategoryColor(pdf.category_id) + "20", color: getCategoryColor(pdf.category_id) }}
                            >
                              {getCategoryName(pdf.category_id)}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
                        {pdf.is_extracted ? (
                          <Badge variant="secondary" className="text-xs bg-green-50 text-green-700">
                            <Sparkles className="w-3 h-3 mr-1" />
                            Texte extrait
                          </Badge>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs h-7"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleExtract(pdf.id);
                            }}
                            disabled={extractingId === pdf.id}
                          >
                            {extractingId === pdf.id ? (
                              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3 mr-1" />
                            )}
                            Extraire texte
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7 ml-auto text-red-500 hover:text-red-600 hover:bg-red-50"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(pdf.id);
                          }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* PDF Viewer Dialog */}
      {selectedPdf && (
        <PDFViewer
          pdf={selectedPdf}
          onClose={() => setSelectedPdf(null)}
          categories={categories}
          onUpdate={fetchPdfs}
        />
      )}
    </div>
  );
};

// PDF Viewer Component
const PDFViewer = ({ pdf, onClose, categories, onUpdate }) => {
  const [numPages, setNumPages] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1);
  const [annotations, setAnnotations] = useState([]);
  const [newNote, setNewNote] = useState("");
  const [activeTab, setActiveTab] = useState("view");
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(pdf.name);
  const [selectedCategoryId, setSelectedCategoryId] = useState(pdf.category_id || "none");

  const pdfUrl = `${API}/pdfs/${pdf.id}/file`;

  useEffect(() => {
    fetchAnnotations();
  }, [pdf.id]);

  const fetchAnnotations = async () => {
    try {
      const response = await axios.get(`${API}/annotations/${pdf.id}`);
      setAnnotations(response.data);
    } catch (error) {
      console.error("Error fetching annotations:", error);
    }
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    try {
      await axios.post(`${API}/annotations`, {
        pdf_id: pdf.id,
        page: pageNumber,
        type: "note",
        content: newNote,
        color: "#FFEB3B"
      });
      toast.success("Note ajoutée");
      setNewNote("");
      fetchAnnotations();
    } catch (error) {
      toast.error("Erreur lors de l'ajout");
    }
  };

  const handleDeleteAnnotation = async (annotationId) => {
    try {
      await axios.delete(`${API}/annotations/${annotationId}`);
      toast.success("Note supprimée");
      fetchAnnotations();
    } catch (error) {
      toast.error("Erreur lors de la suppression");
    }
  };

  const handleUpdatePdf = async () => {
    try {
      await axios.put(`${API}/pdfs/${pdf.id}?name=${encodeURIComponent(newName)}&category_id=${selectedCategoryId || ""}`);
      toast.success("PDF mis à jour");
      setEditingName(false);
      onUpdate();
    } catch (error) {
      toast.error("Erreur lors de la mise à jour");
    }
  };

  const onDocumentLoadSuccess = ({ numPages }) => {
    setNumPages(numPages);
  };

  const pageAnnotations = annotations.filter(a => a.page === pageNumber);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" data-testid="pdf-viewer-modal">
      <div className="bg-white rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-4">
            {editingName ? (
              <div className="flex items-center gap-2">
                <Input
                  data-testid="pdf-name-input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-48"
                />
                <Button size="sm" onClick={handleUpdatePdf} className="bg-teal-600 hover:bg-teal-700">
                  Sauver
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditingName(false)}>
                  Annuler
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-800">{pdf.name}</h2>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingName(true)}>
                  <Edit3 className="w-3 h-3" />
                </Button>
              </div>
            )}
            <Select value={selectedCategoryId} onValueChange={(value) => {
              setSelectedCategoryId(value);
              const categoryId = value === "none" ? "" : value;
              axios.put(`${API}/pdfs/${pdf.id}?category_id=${categoryId}`).then(() => {
                toast.success("Catégorie mise à jour");
                onUpdate();
              });
            }}>
              <SelectTrigger className="w-40" data-testid="category-select">
                <SelectValue placeholder="Catégorie" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sans catégorie</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                      {cat.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={pdfUrl} download={pdf.original_filename}>
                <Download className="w-4 h-4 mr-2" />
                Télécharger
              </a>
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} data-testid="close-viewer-btn">
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* PDF View */}
          <div className="flex-1 flex flex-col bg-slate-100">
            {/* Toolbar */}
            <div className="flex items-center justify-center gap-4 py-3 bg-white border-b">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setPageNumber(Math.max(1, pageNumber - 1))}
                  disabled={pageNumber <= 1}
                  data-testid="prev-page-btn"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-sm text-slate-600 min-w-[80px] text-center">
                  {pageNumber} / {numPages || "?"}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setPageNumber(Math.min(numPages || 1, pageNumber + 1))}
                  disabled={pageNumber >= (numPages || 1)}
                  data-testid="next-page-btn"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
              <div className="h-6 w-px bg-slate-200" />
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setScale(Math.max(0.5, scale - 0.25))}
                  data-testid="zoom-out-btn"
                >
                  <ZoomOut className="w-4 h-4" />
                </Button>
                <span className="text-sm text-slate-600 min-w-[50px] text-center">
                  {Math.round(scale * 100)}%
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setScale(Math.min(2, scale + 0.25))}
                  data-testid="zoom-in-btn"
                >
                  <ZoomIn className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* PDF Document */}
            <ScrollArea className="flex-1">
              <div className="flex justify-center p-6">
                <Document
                  file={pdfUrl}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={
                    <div className="flex items-center justify-center h-96">
                      <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
                    </div>
                  }
                  error={
                    <div className="flex items-center justify-center h-96 text-red-500">
                      Erreur lors du chargement du PDF
                    </div>
                  }
                >
                  <Page
                    pageNumber={pageNumber}
                    scale={scale}
                    className="shadow-lg"
                    renderTextLayer={true}
                    renderAnnotationLayer={true}
                  />
                </Document>
              </div>
            </ScrollArea>
          </div>

          {/* Sidebar */}
          <div className="w-80 border-l border-slate-200 bg-white flex flex-col">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
              <TabsList className="w-full rounded-none border-b">
                <TabsTrigger value="view" className="flex-1">
                  <FileText className="w-4 h-4 mr-2" />
                  Texte
                </TabsTrigger>
                <TabsTrigger value="notes" className="flex-1">
                  <StickyNote className="w-4 h-4 mr-2" />
                  Notes
                </TabsTrigger>
              </TabsList>

              <TabsContent value="view" className="flex-1 mt-0" data-testid="text-tab">
                <ScrollArea className="h-full">
                  <div className="p-4">
                    {pdf.is_extracted ? (
                      <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                        {pdf.extracted_text || "Aucun texte extrait"}
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <Sparkles className="w-8 h-8 mx-auto text-slate-300 mb-3" />
                        <p className="text-sm text-slate-500 mb-3">Le texte n'a pas encore été extrait</p>
                        <Button
                          size="sm"
                          className="bg-teal-600 hover:bg-teal-700"
                          onClick={async () => {
                            try {
                              await axios.post(`${API}/pdfs/${pdf.id}/extract`);
                              toast.success("Texte extrait avec succès");
                              onUpdate();
                            } catch (error) {
                              toast.error("Erreur lors de l'extraction");
                            }
                          }}
                        >
                          <Sparkles className="w-4 h-4 mr-2" />
                          Extraire avec IA
                        </Button>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>

              <TabsContent value="notes" className="flex-1 mt-0 flex flex-col" data-testid="notes-tab">
                <div className="p-4 border-b">
                  <Textarea
                    data-testid="note-input"
                    placeholder="Ajouter une note pour cette page..."
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    className="mb-2"
                    rows={3}
                  />
                  <Button
                    size="sm"
                    className="w-full bg-teal-600 hover:bg-teal-700"
                    onClick={handleAddNote}
                    disabled={!newNote.trim()}
                    data-testid="add-note-btn"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Ajouter note (Page {pageNumber})
                  </Button>
                </div>
                <ScrollArea className="flex-1">
                  <div className="p-4 space-y-3">
                    {pageAnnotations.length === 0 ? (
                      <p className="text-sm text-slate-400 text-center py-4">
                        Aucune note sur cette page
                      </p>
                    ) : (
                      pageAnnotations.map((annotation) => (
                        <div
                          key={annotation.id}
                          className="p-3 rounded-lg border border-slate-200 bg-slate-50"
                          data-testid={`annotation-${annotation.id}`}
                        >
                          <div className="flex items-start justify-between mb-1">
                            <Badge variant="secondary" className="text-xs">
                              Page {annotation.page}
                            </Badge>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-red-500 hover:text-red-600"
                              onClick={() => handleDeleteAnnotation(annotation.id)}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                          <p className="text-sm text-slate-700">{annotation.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
};

function App() {
  return (
    <div className="App">
      <Toaster position="top-right" richColors />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Dashboard />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
