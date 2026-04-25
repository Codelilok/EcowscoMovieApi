import { useState, useMemo } from "react";
import { useParams } from "wouter";
import { 
  useGetItemDetail, 
  getGetItemDetailQueryKey,
  useGetDownloads,
  getGetDownloadsQueryKey
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Star, Clock, Calendar, Globe, Play, Download, Clapperboard, Users, Film, Subtitles, Tv, Frown } from "lucide-react";
import { MovieCard } from "@/components/ui/movie-card";

function formatBytes(bytesStr: string | null | undefined): string {
  if (!bytesStr) return "Unknown size";
  const bytes = parseInt(bytesStr, 10);
  if (isNaN(bytes)) return bytesStr;
  
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export default function TitlePage() {
  const params = useParams();
  const detailPath = params.rest ? `/${params.rest}` : "";

  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(1);
  const [selectedResolution, setSelectedResolution] = useState<string>("auto");

  const { data: detail, isLoading: isLoadingDetail, error: detailError } = useGetItemDetail(
    { detailPath },
    {
      query: {
        enabled: !!detailPath,
        queryKey: getGetItemDetailQueryKey({ detailPath }),
      }
    }
  );

  const subjectId = detail?.subject?.subjectId;
  const isTvSeries = detail?.subject?.subjectType === 2 || detail?.subject?.subjectType === 4;

  // Derive active season/episode for API call
  const activeSeason = isTvSeries ? selectedSeason : 0;
  const activeEpisode = isTvSeries ? selectedEpisode : 0;

  const { data: downloadsData, isLoading: isLoadingDownloads } = useGetDownloads(
    { subjectId: subjectId as string, season: activeSeason, episode: activeEpisode },
    {
      query: {
        enabled: !!subjectId,
        queryKey: getGetDownloadsQueryKey({ subjectId: subjectId as string, season: activeSeason, episode: activeEpisode }),
      }
    }
  );

  const subject = detail?.subject;

  // Initialize season state once data loads
  useMemo(() => {
    if (detail?.seasons && detail.seasons.length > 0 && selectedSeason === 1) {
      setSelectedSeason(detail.seasons[0]);
    }
  }, [detail?.seasons]);

  const currentEpisodes = useMemo(() => {
    if (!detail?.episodesBySeason) return [];
    return detail.episodesBySeason[selectedSeason.toString()] || [];
  }, [detail, selectedSeason]);

  const selectedDownload = useMemo(() => {
    if (!downloadsData?.downloads || downloadsData.downloads.length === 0) return null;
    
    if (selectedResolution === "auto") {
      // Return highest resolution by default
      return [...downloadsData.downloads].sort((a, b) => (b.resolution || 0) - (a.resolution || 0))[0];
    }
    
    return downloadsData.downloads.find(d => d.resolution?.toString() === selectedResolution) || downloadsData.downloads[0];
  }, [downloadsData, selectedResolution]);

  if (isLoadingDetail) {
    return (
      <div className="w-full">
        <div className="w-full h-[50vh] md:h-[70vh] bg-muted relative">
          <Skeleton className="w-full h-full" />
        </div>
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row gap-8 -mt-32 relative z-10">
            <Skeleton className="w-48 md:w-64 aspect-[2/3] rounded-xl flex-shrink-0 shadow-2xl" />
            <div className="flex-1 mt-0 md:mt-32 space-y-4">
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-6 w-1/2" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-6 w-16" />
              </div>
              <Skeleton className="h-32 w-full mt-6" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (detailError || !subject) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-[60vh]">
        <div className="w-20 h-20 bg-destructive/10 rounded-full flex items-center justify-center mb-6">
          <Film className="w-10 h-10 text-destructive" />
        </div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Title Not Found</h2>
        <p className="text-muted-foreground max-w-md">
          We couldn't find the requested title. It may have been removed or the link is invalid.
        </p>
      </div>
    );
  }

  const backdropUrl = subject.stills?.url || subject.cover?.url;
  const hasPlayer = !!selectedDownload?.url;

  return (
    <div className="w-full pb-20">
      {/* Backdrop Hero */}
      <div className="w-full h-[50vh] md:h-[75vh] relative bg-background overflow-hidden">
        {backdropUrl && (
          <>
            <div className="absolute inset-0 bg-background/20 z-10" />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent z-10" />
            <div className="absolute inset-0 bg-gradient-to-r from-background via-background/40 to-transparent z-10" />
            <img 
              src={backdropUrl} 
              alt={subject.title} 
              className="w-full h-full object-cover object-top opacity-60"
            />
          </>
        )}
      </div>

      <div className="container mx-auto px-4 sm:px-6 md:px-8 max-w-7xl">
        <div className="flex flex-col md:flex-row gap-8 lg:gap-12 -mt-32 md:-mt-48 relative z-20">
          
          {/* Left Column: Poster & Actions */}
          <div className="w-48 sm:w-56 md:w-72 flex-shrink-0 mx-auto md:mx-0">
            <div className="rounded-xl overflow-hidden shadow-2xl border border-border/50 bg-card aspect-[2/3]">
              {subject.cover?.url ? (
                <img src={subject.cover.url} alt={subject.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-muted flex items-center justify-center">No Cover</div>
              )}
            </div>
            
            <div className="mt-6 flex flex-col gap-3">
              {downloadsData?.downloads && downloadsData.downloads.length > 0 && !hasPlayer && (
                <Button className="w-full h-12 text-md font-semibold" size="lg">
                  <Play className="w-5 h-5 mr-2 fill-current" /> Play Now
                </Button>
              )}
              {downloadsData?.downloads && downloadsData.downloads.length > 0 && (
                <Button variant="secondary" className="w-full h-12" asChild>
                  <a href={selectedDownload?.url} target="_blank" rel="noopener noreferrer" download>
                    <Download className="w-5 h-5 mr-2" /> Download File
                  </a>
                </Button>
              )}
            </div>
          </div>

          {/* Right Column: Info & Player */}
          <div className="flex-1 mt-4 md:mt-24">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              {subject.releaseDate && (
                <Badge variant="outline" className="bg-background/50 backdrop-blur">
                  {subject.releaseDate.split("-")[0]}
                </Badge>
              )}
              {subject.duration && (
                <Badge variant="outline" className="bg-background/50 backdrop-blur flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {subject.duration} min
                </Badge>
              )}
              {subject.countryName && (
                <Badge variant="outline" className="bg-background/50 backdrop-blur flex items-center gap-1">
                  <Globe className="w-3 h-3" /> {subject.countryName}
                </Badge>
              )}
              {subject.imdbRatingValue && (
                <Badge className="bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 border-amber-500/20 flex items-center gap-1">
                  <Star className="w-3 h-3 fill-current" /> {subject.imdbRatingValue} IMDb
                  {subject.imdbRatingCount && <span className="opacity-70 ml-1">({subject.imdbRatingCount})</span>}
                </Badge>
              )}
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-4 tracking-tight drop-shadow-md">
              {subject.title}
            </h1>

            {subject.genre && (
              <div className="text-primary font-medium mb-6">
                {subject.genre}
              </div>
            )}

            {subject.description && (
              <div className="prose prose-invert max-w-3xl text-muted-foreground mb-8 text-lg leading-relaxed">
                <p>{subject.description}</p>
              </div>
            )}

            {/* Video Player Section */}
            <div className="mt-12 bg-card rounded-xl overflow-hidden border border-border/40 shadow-xl" id="player">
              <div className="p-4 border-b border-border/40 flex flex-wrap justify-between items-center gap-4 bg-muted/30">
                <h3 className="font-semibold flex items-center gap-2">
                  <Clapperboard className="w-5 h-5 text-primary" />
                  {isTvSeries ? `Season ${selectedSeason}, Episode ${selectedEpisode}` : 'Stream'}
                </h3>
                
                {downloadsData?.downloads && downloadsData.downloads.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground font-medium">Quality:</span>
                    <Select value={selectedResolution} onValueChange={setSelectedResolution}>
                      <SelectTrigger className="w-[120px] h-8 text-sm bg-background">
                        <SelectValue placeholder="Resolution" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (Highest)</SelectItem>
                        {Array.from(new Set(downloadsData.downloads.map(d => d.resolution).filter(Boolean))).sort((a,b)=>Number(b)-Number(a)).map(res => (
                          <SelectItem key={`res-${res}`} value={res?.toString() || ""}>
                            {res}p
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              
              <div className="aspect-video bg-black relative flex items-center justify-center">
                {isLoadingDownloads ? (
                  <div className="text-muted-foreground flex flex-col items-center">
                    <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4" />
                    Loading stream...
                  </div>
                ) : hasPlayer ? (
                  <video 
                    controls 
                    className="w-full h-full outline-none"
                    src={selectedDownload.url}
                    poster={backdropUrl}
                    crossOrigin="anonymous"
                  >
                    {downloadsData.captions?.map((caption, i) => (
                      <track
                        key={i}
                        kind="subtitles"
                        src={caption.url}
                        srcLang={caption.lanCode || "en"}
                        label={caption.lanName || caption.lan || "Unknown"}
                        default={i === 0 || caption.lanCode === "en"}
                      />
                    ))}
                    Your browser does not support the video tag.
                  </video>
                ) : (
                  <div className="text-muted-foreground flex flex-col items-center p-8 text-center">
                    <Frown className="w-12 h-12 mb-4 opacity-20" />
                    <p>No playable streams found for this title.</p>
                  </div>
                )}
              </div>
              
              {hasPlayer && selectedDownload && (
                <div className="p-3 bg-muted/20 border-t border-border/40 text-xs text-muted-foreground flex flex-wrap gap-4 justify-between">
                  <span className="flex items-center gap-1"><Subtitles className="w-3 h-3" /> {downloadsData.captions?.length || 0} Subtitles available</span>
                  <span className="flex items-center gap-1"><Download className="w-3 h-3" /> {formatBytes(selectedDownload.size)} • {selectedDownload.codecName || 'Unknown codec'}</span>
                </div>
              )}
            </div>

            {/* TV Series Episode Selector */}
            {isTvSeries && detail.seasons && detail.seasons.length > 0 && (
              <div className="mt-8 bg-card border border-border/40 rounded-xl p-4 md:p-6 shadow-sm">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <Tv className="w-5 h-5 text-primary" /> Episodes
                  </h3>
                  <Select value={selectedSeason.toString()} onValueChange={(val) => setSelectedSeason(parseInt(val, 10))}>
                    <SelectTrigger className="w-[180px] bg-background">
                      <SelectValue placeholder="Select Season" />
                    </SelectTrigger>
                    <SelectContent>
                      {detail.seasons.map(s => (
                        <SelectItem key={`s-${s}`} value={s.toString()}>
                          Season {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {currentEpisodes.map((ep) => {
                    const epNum = ep.episode || 0;
                    const isActive = selectedEpisode === epNum;
                    return (
                      <button
                        key={`ep-${epNum}`}
                        onClick={() => setSelectedEpisode(epNum)}
                        className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${
                          isActive 
                            ? 'bg-primary text-primary-foreground border-primary shadow-md' 
                            : 'bg-background border-border/50 hover:border-primary/50 hover:bg-muted'
                        }`}
                      >
                        <span className="font-semibold text-lg">{epNum}</span>
                        <span className={`text-xs truncate w-full text-center mt-1 ${isActive ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                          {ep.title || `Episode ${epNum}`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Additional Info Tabs */}
            <div className="mt-12">
              <Tabs defaultValue="cast">
                <TabsList className="bg-muted/50 border border-border/30 mb-6">
                  <TabsTrigger value="cast" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                    <Users className="w-4 h-4 mr-2" /> Cast & Crew
                  </TabsTrigger>
                  {detail.relatedPosts && detail.relatedPosts.length > 0 && (
                    <TabsTrigger value="related" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                      <Film className="w-4 h-4 mr-2" /> Related
                    </TabsTrigger>
                  )}
                </TabsList>
                
                <TabsContent value="cast" className="mt-0">
                  {detail.stars && detail.stars.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                      {detail.stars.map((star, i) => (
                        <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-card border border-border/40">
                          <div className="w-12 h-12 rounded-full overflow-hidden bg-muted flex-shrink-0 border border-border">
                            {star.avatarUrl ? (
                              <img src={star.avatarUrl} alt={star.name} className="w-full h-full object-cover" loading="lazy" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                                <Users className="w-5 h-5 opacity-50" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-sm truncate">{star.name}</p>
                            {star.character && (
                              <p className="text-xs text-muted-foreground truncate">{star.character}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted-foreground italic">No cast information available.</p>
                  )}
                </TabsContent>
                
                {detail.relatedPosts && detail.relatedPosts.length > 0 && (
                  <TabsContent value="related" className="mt-0">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 md:gap-6">
                      {detail.relatedPosts.map((item, i) => (
                        <MovieCard key={i} item={item} />
                      ))}
                    </div>
                  </TabsContent>
                )}
              </Tabs>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
