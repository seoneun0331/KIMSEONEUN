"use client";

import { useEffect, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";

// 펭귄 및 얼음 게임 타입 정의
interface IceFloe {
  x: number;
  width: number;
}

interface GameLane {
  y: number;
  height: number;
  speed: number;
  direction: number; // 1: 우측, -1: 좌측
  floes: IceFloe[];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

interface LeaderboardEntry {
  player_name: string;
  score: number;
  created_at: string;
}

export default function GamePage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  
  // React 상태 관리
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [gameState, setGameState] = useState<"START" | "PLAYING" | "GAMEOVER">("START");
  const [playerName, setPlayerName] = useState("");
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dbStatus, setDbStatus] = useState<"connected" | "local">("local");
  const [activeTab, setActiveTab] = useState<"leaderboard" | "sql">("leaderboard");
  const [isCopied, setIsCopied] = useState(false);

  // 게임 물리 루프용 Refs (렌더링 성능 최적화 및 최신 값 보존)
  const scoreRef = useRef(0);
  const gameStateRef = useRef<"START" | "PLAYING" | "GAMEOVER">("START");
  const penguinRef = useRef({
    x: 400,
    y: 430,
    radius: 18,
    lane: 0, // 0: 출발지(남극 아래), 1~3: 유빙 레인, 4: 목적지(북쪽 위)
    targetLane: 0,
    jumpProgress: 0, // 0에서 1로 이동
    isJumping: false,
    xOffsetOnIce: 0, // 얼음판에 올라탔을 때 얼음 중심과의 X 거리
    facing: "UP" as "UP" | "DOWN", // 펭귄이 바라보는 방향 및 진행 방향
  });

  const lanesRef = useRef<GameLane[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const snowParticlesRef = useRef<{ x: number; y: number; r: number; d: number }[]>([]);
  const animationFrameId = useRef<number | null>(null);

  // SQL 쿼리 가이드 내용
  const sqlQuery = `-- 펭귄 점수 저장용 테이블 생성
CREATE TABLE IF NOT EXISTS public.penguin_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    player_name VARCHAR(50) NOT NULL DEFAULT '익명의 펭귄',
    score INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- RLS (Row Level Security) 활성화
ALTER TABLE public.penguin_scores ENABLE ROW LEVEL SECURITY;

-- 누구나 리더보드를 조회할 수 있도록 SELECT 정책 추가
CREATE POLICY "Allow public read access"
ON public.penguin_scores
FOR SELECT
USING (true);

-- 누구나 점수를 등록할 수 있도록 INSERT 정책 추가
CREATE POLICY "Allow public insert access"
ON public.penguin_scores
FOR INSERT
WITH CHECK (true);

-- 점수 기준 내림차순 인덱스 생성 (성능 최적화)
CREATE INDEX IF NOT EXISTS penguin_scores_score_idx ON public.penguin_scores (score DESC);`;

  // 1. 리더보드 데이터 로드
  const fetchLeaderboard = async () => {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from("penguin_scores")
          .select("player_name, score, created_at")
          .order("score", { ascending: false })
          .limit(10);
        
        if (error) throw error;
        
        setLeaderboard(data || []);
        setDbStatus("connected");
      } catch (err) {
        console.error("Supabase 리더보드 로드 실패, 로컬 스토리지 모드로 전환:", err);
        loadLocalLeaderboard();
        setDbStatus("local");
      }
    } else {
      loadLocalLeaderboard();
      setDbStatus("local");
    }
  };

  const loadLocalLeaderboard = () => {
    const localData = localStorage.getItem("penguin_leaderboard");
    if (localData) {
      try {
        setLeaderboard(JSON.parse(localData));
      } catch {
        setLeaderboard([]);
      }
    } else {
      // 더미 데이터 초기 세팅
      const dummy = [
        { player_name: "황제펭귄", score: 15, created_at: new Date().toISOString() },
        { player_name: "아델리펭귄", score: 10, created_at: new Date().toISOString() },
        { player_name: "젠투펭귄", score: 5, created_at: new Date().toISOString() },
      ];
      localStorage.setItem("penguin_leaderboard", JSON.stringify(dummy));
      setLeaderboard(dummy);
    }
  };

  // 2. 최고 점수 및 닉네임 로드
  useEffect(() => {
    const storedHighScore = localStorage.getItem("penguin_high_score");
    if (storedHighScore) {
      setHighScore(parseInt(storedHighScore, 10));
    }
    const storedName = localStorage.getItem("penguin_player_name");
    if (storedName) {
      setPlayerName(storedName);
    }
    fetchLeaderboard();
  }, []);

  // 3. 게임 엔진 초기화
  const initGame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // 레인 위치 설정 (Canvas 높이 500 기준)
    // 0: 출발지 (y=440), 1~3: 유빙 (y=340, 240, 140), 4: 목적지 (y=40)
    lanesRef.current = [
      { y: 410, height: 90, speed: 0, direction: 1, floes: [] }, // 출발지 (얼음 육지)
      {
        y: 310,
        height: 60,
        speed: 1.8,
        direction: 1, // 우측으로 이동
        floes: [
          { x: 100, width: 120 },
          { x: 380, width: 120 },
          { x: 660, width: 120 },
        ],
      },
      {
        y: 210,
        height: 60,
        speed: 2.2,
        direction: -1, // 좌측으로 이동
        floes: [
          { x: 150, width: 110 },
          { x: 450, width: 110 },
          { x: 750, width: 110 },
        ],
      },
      {
        y: 110,
        height: 60,
        speed: 2.6,
        direction: 1, // 우측으로 이동
        floes: [
          { x: 80, width: 100 },
          { x: 350, width: 100 },
          { x: 620, width: 100 },
        ],
      },
      { y: 0, height: 80, speed: 0, direction: 1, floes: [] }, // 목적지 (얼음 육지)
    ];

    // 펭귄 초기 위치 (출발지 중앙)
    penguinRef.current = {
      x: 400,
      y: 450,
      radius: 16,
      lane: 0,
      targetLane: 0,
      jumpProgress: 0,
      isJumping: false,
      xOffsetOnIce: 0,
      facing: "UP",
    };

    // 눈 파티클 생성
    const snowList = [];
    for (let i = 0; i < 60; i++) {
      snowList.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 2 + 1,
        d: Math.random() * 1 + 0.5,
      });
    }
    snowParticlesRef.current = snowList;
    particlesRef.current = [];
  };

  // 4. 점프 명령 처리
  const triggerJump = () => {
    const penguin = penguinRef.current;
    if (penguin.isJumping || gameStateRef.current !== "PLAYING") return;

    penguin.isJumping = true;
    penguin.jumpProgress = 0;
    
    // 현재 보고 있는 방향에 따라 타겟 레인 설정
    if (penguin.facing === "UP") {
      penguin.targetLane = penguin.lane + 1;
    } else {
      penguin.targetLane = penguin.lane - 1;
    }
  };

  // 5. 키보드 이벤트 핸들러
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "KeyW" || e.code === "KeyS") {
        e.preventDefault(); // 스크롤 방지
        
        // 방향 명시적 전환 (Arrow keys)
        if (e.code === "ArrowUp" || e.code === "KeyW") {
          penguinRef.current.facing = "UP";
        } else if (e.code === "ArrowDown" || e.code === "KeyS") {
          penguinRef.current.facing = "DOWN";
        }
        
        triggerJump();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [gameState]);

  // 6. 물보라 이펙트 생성
  const createSplash = (x: number, y: number) => {
    const splashParticles: Particle[] = [];
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4 + 2;
      splashParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - Math.random() * 3, // 위쪽으로 튀기게
        radius: Math.random() * 4 + 2,
        color: i % 2 === 0 ? "#e0f2fe" : "#38bdf8",
        alpha: 1,
        life: 0,
        maxLife: Math.random() * 20 + 20,
      });
    }
    particlesRef.current.push(...splashParticles);
  };

  // 7. 축하 성공 이펙트 생성
  const createCelebrate = (x: number, y: number) => {
    const starParticles: Particle[] = [];
    for (let i = 0; i < 30; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 3;
      const colors = ["#fbbf24", "#34d399", "#60a5fa", "#f472b6", "#a78bfa"];
      starParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: Math.random() * 3 + 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1,
        life: 0,
        maxLife: Math.random() * 30 + 30,
      });
    }
    particlesRef.current.push(...starParticles);
  };

  // 8. 게임 메인 루프 (Canvas Rendering & Physics)
  useEffect(() => {
    let lastTime = performance.now();

    const loop = (time: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animationFrameId.current = requestAnimationFrame(loop);
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        animationFrameId.current = requestAnimationFrame(loop);
        return;
      }

      const deltaTime = (time - lastTime) / 16.666; // 표준 60fps 기준 비율
      lastTime = time;

      // 화면 지우기 (그라데이션 바다 배경)
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, "#082f49"); // 아주 짙은 청색
      grad.addColorStop(0.5, "#0c4a6e");
      grad.addColorStop(1, "#0284c7"); // 조금 밝은 바다색
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // 바다 물결 이펙트 그리기
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        const waveY = 100 + i * 80;
        ctx.moveTo(0, waveY);
        for (let x = 0; x <= canvas.width; x += 40) {
          const waveOffset = Math.sin((x + time * 0.05) * 0.02) * 5;
          ctx.lineTo(x, waveY + waveOffset);
        }
        ctx.stroke();
      }

      // 8-1. 레인 및 유빙 물리/그리기 업데이트
      const lanes = lanesRef.current;
      lanes.forEach((lane, laneIdx) => {
        // 출발지 & 목적지 그리기 (얼음 육지)
        if (laneIdx === 0 || laneIdx === 4) {
          ctx.fillStyle = "#f8fafc";
          ctx.shadowColor = "rgba(0, 0, 0, 0.2)";
          ctx.shadowBlur = 10;
          
          if (laneIdx === 0) {
            // 하단 출발지
            ctx.beginPath();
            ctx.moveTo(-50, lane.y);
            ctx.bezierCurveTo(200, lane.y - 15, 600, lane.y - 15, canvas.width + 50, lane.y);
            ctx.lineTo(canvas.width + 50, canvas.height + 50);
            ctx.lineTo(-50, canvas.height + 50);
            ctx.closePath();
            ctx.fill();

            // 얼음 텍스처 데코레이션
            ctx.strokeStyle = "#e2e8f0";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(100, lane.y + 20);
            ctx.lineTo(150, lane.y + 25);
            ctx.moveTo(500, lane.y + 15);
            ctx.lineTo(550, lane.y + 10);
            ctx.stroke();
            
            // 이정표 팻말 데코
            ctx.fillStyle = "#854d0e";
            ctx.fillRect(120, lane.y - 30, 8, 30);
            ctx.fillStyle = "#a16207";
            ctx.fillRect(95, lane.y - 50, 58, 20);
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 10px Inter, sans-serif";
            ctx.fillText("START 🐧", 102, lane.y - 36);

          } else {
            // 상단 목적지
            ctx.beginPath();
            ctx.moveTo(-50, lane.y + lane.height);
            ctx.bezierCurveTo(200, lane.y + lane.height + 15, 600, lane.y + lane.height + 15, canvas.width + 50, lane.y + lane.height);
            ctx.lineTo(canvas.width + 50, -50);
            ctx.lineTo(-50, -50);
            ctx.closePath();
            ctx.fill();

            // 이정표 팻말 데코
            ctx.fillStyle = "#854d0e";
            ctx.fillRect(680, lane.y + lane.height, 8, 30);
            ctx.fillStyle = "#a16207";
            ctx.fillRect(655, lane.y + lane.height + 10, 58, 20);
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 10px Inter, sans-serif";
            ctx.fillText("GOAL 🏁", 665, lane.y + lane.height + 24);

            // 목적지 데코레이션 (눈사람)
            ctx.fillStyle = "#ffffff";
            ctx.shadowBlur = 0;
            ctx.beginPath();
            ctx.arc(600, lane.y + 40, 16, 0, Math.PI * 2);
            ctx.arc(600, lane.y + 18, 10, 0, Math.PI * 2);
            ctx.fill();
            // 눈사람 눈/코
            ctx.fillStyle = "#000000";
            ctx.beginPath();
            ctx.arc(597, lane.y + 16, 1.5, 0, Math.PI * 2);
            ctx.arc(603, lane.y + 16, 1.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ea580c"; // 오렌지 코
            ctx.beginPath();
            ctx.moveTo(600, lane.y + 18);
            ctx.lineTo(606, lane.y + 20);
            ctx.lineTo(600, lane.y + 22);
            ctx.fill();
          }
          ctx.shadowBlur = 0; // 그림자 초기화
        } else {
          // 중간 유빙 레인 물리 업데이트 및 그리기
          lane.floes.forEach((floe) => {
            // 유빙 이동
            floe.x += lane.speed * lane.direction * deltaTime;

            // 경계 이탈 시 반대편 재배치
            if (lane.direction === 1 && floe.x > canvas.width) {
              floe.x = -floe.width;
            } else if (lane.direction === -1 && floe.x + floe.width < 0) {
              floe.x = canvas.width;
            }

            // 유빙(얼음판) 그리기
            ctx.save();
            ctx.shadowColor = "rgba(2, 132, 199, 0.4)";
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 4;
            
            // 유리/얼음 스타일 그라데이션
            const iceGrad = ctx.createLinearGradient(floe.x, lane.y, floe.x, lane.y + lane.height);
            iceGrad.addColorStop(0, "#ffffff");
            iceGrad.addColorStop(0.3, "#e0f2fe");
            iceGrad.addColorStop(1, "#bae6fd");
            
            ctx.fillStyle = iceGrad;
            ctx.strokeStyle = "#e0f2fe";
            ctx.lineWidth = 2;
            
            // 둥근 사각형으로 유빙 그리기
            const radius = 10;
            ctx.beginPath();
            ctx.moveTo(floe.x + radius, lane.y);
            ctx.lineTo(floe.x + floe.width - radius, lane.y);
            ctx.quadraticCurveTo(floe.x + floe.width, lane.y, floe.x + floe.width, lane.y + radius);
            ctx.lineTo(floe.x + floe.width, lane.y + lane.height - radius);
            ctx.quadraticCurveTo(floe.x + floe.width, lane.y + lane.height, floe.x + floe.width - radius, lane.y + lane.height);
            ctx.lineTo(floe.x + radius, lane.y + lane.height);
            ctx.quadraticCurveTo(floe.x, lane.y + lane.height, floe.x, lane.y + lane.height - radius);
            ctx.lineTo(floe.x, lane.y + radius);
            ctx.quadraticCurveTo(floe.x, lane.y, floe.x + radius, lane.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // 유빙 내부 결/디테일 선
            ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(floe.x + 15, lane.y + 10);
            ctx.lineTo(floe.x + floe.width - 25, lane.y + 10);
            ctx.moveTo(floe.x + 10, lane.y + lane.height - 15);
            ctx.lineTo(floe.x + floe.width - 15, lane.y + lane.height - 15);
            ctx.stroke();

            ctx.restore();
          });
        }
      });

      // 8-2. 펭귄 물리 엔진 업데이트
      const penguin = penguinRef.current;
      if (gameStateRef.current === "PLAYING") {
        if (penguin.isJumping) {
          // 점프 모션 계산 (포물선 운동)
          penguin.jumpProgress += 0.08 * deltaTime;
          if (penguin.jumpProgress >= 1) {
            // 점프 완료 착지 시점
            penguin.jumpProgress = 1;
            penguin.isJumping = false;
            penguin.lane = penguin.targetLane;

            // 착지 후 생사/성공 판정
            const currentLaneData = lanes[penguin.lane];
            if (penguin.lane === 0 || penguin.lane === 4) {
              // 안전 지대 (출발지 또는 목적지 육지) 착지 성공
              penguin.y = penguin.lane === 0 ? 450 : 50;
              createCelebrate(penguin.x, penguin.y);
              
              // 목적지 도달 성공 판정!
              if ((penguin.lane === 4 && penguin.facing === "UP") || (penguin.lane === 0 && penguin.facing === "DOWN")) {
                // 점수 가산
                scoreRef.current += 1;
                setScore(scoreRef.current);
                
                // 방향 대전환
                if (penguin.lane === 4) {
                  penguin.facing = "DOWN";
                } else {
                  penguin.facing = "UP";
                }
                
                // 골인 이펙트
                createCelebrate(penguin.x, penguin.y);
              }
            } else {
              // 움직이는 유빙 레인 착지 검사
              let landed = false;
              for (const floe of currentLaneData.floes) {
                // 펭귄 중심축이 유빙 영역 안에 들어가 있으면 착지 성공
                if (penguin.x >= floe.x && penguin.x <= floe.x + floe.width) {
                  landed = true;
                  penguin.xOffsetOnIce = penguin.x - floe.x; // 유빙과의 상대적 X 거리 기록
                  break;
                }
              }

              if (landed) {
                // 안전 착지! 펭귄 Y좌표 레인 중앙에 맞춤
                penguin.y = currentLaneData.y + currentLaneData.height / 2;
              } else {
                // 물에 풍덩! 사망 처리
                gameStateRef.current = "GAMEOVER";
                setGameState("GAMEOVER");
                
                // 물보라 이펙트
                createSplash(penguin.x, currentLaneData.y + currentLaneData.height / 2);
                
                // 하이스코어 갱신 검사
                if (scoreRef.current > highScore) {
                  setHighScore(scoreRef.current);
                  localStorage.setItem("penguin_high_score", scoreRef.current.toString());
                }
              }
            }
          } else {
            // 점프 도중 X, Y 위치 연산
            const startLaneY = lanes[penguin.lane].y + (penguin.lane === 0 || penguin.lane === 4 ? 40 : 30);
            const targetLaneY = lanes[penguin.targetLane].y + (penguin.targetLane === 0 || penguin.targetLane === 4 ? 40 : 30);
            
            // Y축 포물선
            const currentY = startLaneY + (targetLaneY - startLaneY) * penguin.jumpProgress;
            const heightArc = 60 * Math.sin(penguin.jumpProgress * Math.PI); // 포물선 고도 높이
            penguin.y = currentY - heightArc;

            // X축은 점프 시작할 때 서있던 얼음판 속도의 영향을 받아 공중에서도 관성으로 미세하게 떠밀리거나
            // 기본 수직/바다 위 수평 위치 유지
            if (penguin.lane !== 0 && penguin.lane !== 4) {
              const prevLane = lanes[penguin.lane];
              penguin.x += prevLane.speed * prevLane.direction * (1 - penguin.jumpProgress) * deltaTime;
            }
            if (penguin.targetLane !== 0 && penguin.targetLane !== 4) {
              const nextLane = lanes[penguin.targetLane];
              penguin.x += nextLane.speed * nextLane.direction * penguin.jumpProgress * deltaTime;
            }
          }
        } else {
          // 점프 중이 아닐 때 (얼음 위에 가만히 타고 흘러가는 물리 업데이트)
          if (penguin.lane !== 0 && penguin.lane !== 4) {
            const currentLaneData = lanes[penguin.lane];
            let activeFloe = null;

            // 현재 타 있는 얼음판 찾기
            for (const floe of currentLaneData.floes) {
              if (penguin.x >= floe.x - penguin.radius && penguin.x <= floe.x + floe.width + penguin.radius) {
                activeFloe = floe;
                break;
              }
            }

            if (activeFloe) {
              // 얼음판의 움직임에 동조하여 이동
              penguin.x = activeFloe.x + penguin.xOffsetOnIce;
              penguin.y = currentLaneData.y + currentLaneData.height / 2;
            } else {
              // 얼음판 밖으로 강제 이탈 시 물에 빠짐 처리
              gameStateRef.current = "GAMEOVER";
              setGameState("GAMEOVER");
              createSplash(penguin.x, currentLaneData.y + currentLaneData.height / 2);
              
              if (scoreRef.current > highScore) {
                setHighScore(scoreRef.current);
                localStorage.setItem("penguin_high_score", scoreRef.current.toString());
              }
            }
          } else {
            // 시작지/목적지 지면 위에서는 움직이지 않음
            penguin.y = penguin.lane === 0 ? 450 : 50;
          }

          // 화면 벽(좌우) 충돌 처리
          if (penguin.x < penguin.radius) {
            penguin.x = penguin.radius;
            if (penguin.lane !== 0 && penguin.lane !== 4) {
              // 벽에 밀려서 얼음 밖으로 이탈하면 아웃
              gameStateRef.current = "GAMEOVER";
              setGameState("GAMEOVER");
              createSplash(penguin.x, penguin.y);
            }
          } else if (penguin.x > canvas.width - penguin.radius) {
            penguin.x = canvas.width - penguin.radius;
            if (penguin.lane !== 0 && penguin.lane !== 4) {
              gameStateRef.current = "GAMEOVER";
              setGameState("GAMEOVER");
              createSplash(penguin.x, penguin.y);
            }
          }
        }
      }

      // 8-3. 펭귄 그리기 (오브젝트 렌더링)
      if (gameStateRef.current !== "GAMEOVER" || particlesRef.current.length > 0) {
        ctx.save();
        
        // 점프 도중 회전 각도 및 크기 왜곡 애니메이션 효과 적용
        let angle = 0;
        let scaleX = 1;
        let scaleY = 1;
        if (penguin.isJumping) {
          angle = Math.sin(penguin.jumpProgress * Math.PI) * 0.15 * (penguin.facing === "UP" ? 1 : -1);
          scaleX = 1 - Math.sin(penguin.jumpProgress * Math.PI) * 0.1;
          scaleY = 1 + Math.sin(penguin.jumpProgress * Math.PI) * 0.15;
        }

        ctx.translate(penguin.x, penguin.y);
        ctx.rotate(angle);
        ctx.scale(scaleX, scaleY);

        // 그림자 효과 (공중에 떠있을 때는 그림자를 아래 바다에 그림)
        ctx.shadowColor = "rgba(0, 0, 0, 0.4)";
        ctx.shadowBlur = penguin.isJumping ? 15 : 6;
        ctx.shadowOffsetY = penguin.isJumping ? 20 * (1 - Math.sin(penguin.jumpProgress * Math.PI)) : 3;

        // 발 (오렌지색)
        ctx.fillStyle = "#ea580c";
        ctx.beginPath();
        ctx.ellipse(-8, 14, 6, 4, 0, 0, Math.PI * 2);
        ctx.ellipse(8, 14, 6, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // 몸통 (검정 타원형)
        ctx.fillStyle = "#1e293b"; // 슬레이트 다크 컬러
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 17, 0, 0, Math.PI * 2);
        ctx.fill();

        // 날개 (몸통 좌우)
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        // 점프 시 날개를 위로 펄럭이게 연출
        const wingYOffset = penguin.isJumping ? -Math.sin(penguin.jumpProgress * Math.PI) * 8 : 0;
        ctx.ellipse(-16, wingYOffset, 4, 9, Math.PI / 12, 0, Math.PI * 2);
        ctx.ellipse(16, wingYOffset, 4, 9, -Math.PI / 12, 0, Math.PI * 2);
        ctx.fill();

        // 배 (하얀 타원형)
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "transparent"; // 내부는 그림자 제거
        ctx.beginPath();
        ctx.ellipse(0, 3, 11, 13, 0, 0, Math.PI * 2);
        ctx.fill();

        // 얼굴 디테일 (눈)
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(-5, -6, 4, 0, Math.PI * 2);
        ctx.arc(5, -6, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#000000";
        ctx.beginPath();
        // 진행 방향에 따라 눈동자 위치 변경
        const pupilOffset = penguin.facing === "UP" ? -1 : 1;
        ctx.arc(-5, -6 + pupilOffset, 2, 0, Math.PI * 2);
        ctx.arc(5, -6 + pupilOffset, 2, 0, Math.PI * 2);
        ctx.fill();

        // 부리 (노랑 세모)
        ctx.fillStyle = "#eab308";
        ctx.beginPath();
        ctx.moveTo(-4, -2);
        ctx.lineTo(4, -2);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();

        // 빨간 목도리 (프리미엄 포인트 데코!)
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.roundRect(-10, 5, 20, 4, 2);
        ctx.fill();
        // 목도리 꼬리 날림
        ctx.beginPath();
        ctx.moveTo(6, 8);
        ctx.lineTo(12, 18 + (penguin.isJumping ? Math.sin(time * 0.02) * 3 : 0));
        ctx.lineTo(8, 18);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // 8-4. 점프 가이드 화살표 그리기
      if (gameStateRef.current === "PLAYING" && !penguin.isJumping) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        
        ctx.beginPath();
        ctx.moveTo(penguin.x, penguin.y);
        const arrowDir = penguin.facing === "UP" ? -1 : 1;
        ctx.lineTo(penguin.x, penguin.y + arrowDir * 70);
        ctx.stroke();

        // 화살표 머리
        ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
        ctx.beginPath();
        ctx.moveTo(penguin.x, penguin.y + arrowDir * 78);
        ctx.lineTo(penguin.x - 8, penguin.y + arrowDir * 66);
        ctx.lineTo(penguin.x + 8, penguin.y + arrowDir * 66);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 8-5. 이펙트 파티클 시스템 업데이트 및 그리기
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * deltaTime;
        p.y += p.vy * deltaTime;
        p.vy += 0.1 * deltaTime; // 중력 적용
        p.life += deltaTime;
        p.alpha = 1 - p.life / p.maxLife;

        if (p.life >= p.maxLife || p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 8-6. 내리는 함박눈 파티클 그리기
      const snows = snowParticlesRef.current;
      ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
      snows.forEach((s) => {
        s.y += s.d * deltaTime;
        s.x += Math.sin(s.y * 0.01) * 0.5 * deltaTime;

        if (s.y > canvas.height) {
          s.y = -10;
          s.x = Math.random() * canvas.width;
        }

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // 8-7. 게임 오버 텍스트 오버레이 (Canvas 내 자체 안내)
      if (gameStateRef.current === "GAMEOVER") {
        ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.font = "bold 32px Inter, sans-serif";
        ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
        ctx.shadowBlur = 4;
        ctx.fillText("게임 오버! 🌊", canvas.width / 2, canvas.height / 2 - 30);
        
        ctx.font = "16px Inter, sans-serif";
        ctx.fillStyle = "#e0f2fe";
        ctx.fillText("펭귄이 차가운 물에 빠졌습니다.", canvas.width / 2, canvas.height / 2 + 10);
        ctx.fillText("최종 점수: " + scoreRef.current + " 점", canvas.width / 2, canvas.height / 2 + 40);
        ctx.font = "bold 14px Inter, sans-serif";
        ctx.fillStyle = "#38bdf8";
        ctx.fillText("기록을 아래 폼에 입력해 저장하세요!", canvas.width / 2, canvas.height / 2 + 80);
        ctx.shadowBlur = 0;
      }

      // 8-8. 대기(시작) 화면 텍스트 오버레이
      if (gameStateRef.current === "START") {
        ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.font = "bold 36px Inter, sans-serif";
        ctx.shadowColor = "rgba(56, 189, 248, 0.8)";
        ctx.shadowBlur = 10;
        ctx.fillText("아이스 점퍼 펭귄 🐧", canvas.width / 2, canvas.height / 2 - 40);
        ctx.shadowBlur = 0;

        ctx.font = "16px Inter, sans-serif";
        ctx.fillStyle = "#cbd5e1";
        ctx.fillText("좌우로 빠르게 움직이는 얼음 위를 뛰어넘어 반대편 육지로 도달하세요!", canvas.width / 2, canvas.height / 2 + 10);
        ctx.fillText("목적지 왕복 성공 시 점수를 획득합니다.", canvas.width / 2, canvas.height / 2 + 35);
        ctx.fillStyle = "#facc15";
        ctx.font = "bold 14px Inter, sans-serif";
        ctx.fillText("조작법: Spacebar / 방향키 Up-Down / 점프 버튼 클릭", canvas.width / 2, canvas.height / 2 + 75);

        ctx.fillStyle = "#38bdf8";
        ctx.font = "bold 16px Inter, sans-serif";
        ctx.fillText("▶ 클릭하여 시작하기 ◀", canvas.width / 2, canvas.height / 2 + 120);
      }

      animationFrameId.current = requestAnimationFrame(loop);
    };

    animationFrameId.current = requestAnimationFrame(loop);
    return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [highScore]);

  // 9. 게임 제어 트리거 함수들
  const startGame = () => {
    scoreRef.current = 0;
    setScore(0);
    gameStateRef.current = "PLAYING";
    setGameState("PLAYING");
    initGame();
  };

  const handleCanvasClick = () => {
    if (gameState === "START") {
      startGame();
    } else if (gameState === "PLAYING") {
      triggerJump();
    }
  };

  // 10. 스코어 제출
  const handleScoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = playerName.trim() || "익명의 펭귄";
    setIsSubmitting(true);

    try {
      if (isSupabaseConfigured && supabase && dbStatus === "connected") {
        const { error } = await supabase
          .from("penguin_scores")
          .insert([{ player_name: finalName, score: score }]);
        
        if (error) throw error;
      } else {
        // LocalStorage 모드 백업 저장
        const localData = localStorage.getItem("penguin_leaderboard");
        let list: LeaderboardEntry[] = [];
        if (localData) {
          list = JSON.parse(localData);
        }
        list.push({ player_name: finalName, score: score, created_at: new Date().toISOString() });
        list.sort((a, b) => b.score - a.score);
        list = list.slice(0, 10);
        localStorage.setItem("penguin_leaderboard", JSON.stringify(list));
      }

      localStorage.setItem("penguin_player_name", finalName);
      alert("점수가 등록되었습니다! 🐧✨");
      setGameState("START");
      gameStateRef.current = "START";
      setScore(0);
      fetchLeaderboard();
    } catch (err) {
      console.error(err);
      alert("등록 중 에러가 발생했습니다. 로컬 리더보드에 저장합니다.");
      // 로컬 스토리지에 세이브
      const localData = localStorage.getItem("penguin_leaderboard");
      let list: LeaderboardEntry[] = [];
      if (localData) {
        list = JSON.parse(localData);
      }
      list.push({ player_name: finalName, score: score, created_at: new Date().toISOString() });
      list.sort((a, b) => b.score - a.score);
      list = list.slice(0, 10);
      localStorage.setItem("penguin_leaderboard", JSON.stringify(list));
      localStorage.setItem("penguin_player_name", finalName);
      setGameState("START");
      gameStateRef.current = "START";
      setScore(0);
      fetchLeaderboard();
    } finally {
      setIsSubmitting(false);
    }
  };

  // SQL 클립보드 복사
  const copyToClipboard = () => {
    navigator.clipboard.writeText(sqlQuery);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // 반응형 캔버스 리사이즈 처리
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      
      const width = container.clientWidth;
      canvas.width = 800; // 고정 물리 해상도
      canvas.height = 500;
    };

    window.addEventListener("resize", handleResize);
    handleResize(); // 마운트 시 최초 실행
    initGame();

    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        
        {/* 상단 헤더 섹션 */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-400 mb-4 border border-blue-500/20">
            ❄️ Antarctic Adventures 
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl bg-gradient-to-r from-blue-400 via-indigo-200 to-sky-400 bg-clip-text text-transparent">
            아이스 점퍼 펭귄 (Ice Jumper)
          </h1>
          <p className="mt-3 text-lg text-slate-400 max-w-2xl mx-auto">
            움직이는 유빙의 타이밍에 맞춰 점프하여 바다를 건너보세요. 최고 기록을 달성하고 데이터베이스에 등록해 경쟁하세요!
          </p>
        </div>

        {/* 메인 대시보드 구조 (2컬럼 그리드) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          
          {/* 왼쪽 컬럼: 게임 캔버스 및 수동 컨트롤러 */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-slate-800/80 backdrop-blur-xl border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl p-4 sm:p-6">
              
              {/* 스코어보드 바 */}
              <div className="flex items-center justify-between mb-4 px-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-400 uppercase tracking-wider">현재 점수</span>
                  <span className="text-2xl font-black text-blue-400 animate-pulse">{score}</span>
                </div>
                
                <div className="flex items-center gap-3">
                  <div className="text-xs bg-slate-700/60 rounded-lg px-2.5 py-1 text-slate-400">
                    진행 방향: <span className="font-bold text-white">{penguinRef.current.facing === "UP" ? "위로 전진 ⬆️" : "아래로 복귀 ⬇️"}</span>
                  </div>
                  <div className="text-xs font-medium text-slate-400">
                    최고 점수: <span className="text-yellow-400 font-bold text-base">{highScore}</span>
                  </div>
                </div>
              </div>

              {/* 게임 플레이 캔버스 */}
              <div ref={containerRef} className="relative w-full aspect-[8/5] rounded-2xl overflow-hidden border-2 border-slate-700 bg-sky-950">
                <canvas
                  ref={canvasRef}
                  onClick={handleCanvasClick}
                  className="absolute inset-0 w-full h-full object-contain cursor-pointer"
                />
              </div>

              {/* 하단 점프 조작 영역 */}
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-850 p-4 rounded-2xl border border-slate-750">
                <div className="text-xs text-slate-400 text-center sm:text-left">
                  <span className="font-bold text-slate-200">데스크톱 조작</span>: <kbd className="bg-slate-700 px-1.5 py-0.5 rounded text-white text-[11px] shadow">Spacebar</kbd> 또는 <kbd className="bg-slate-700 px-1.5 py-0.5 rounded text-white text-[11px] shadow">ArrowUp/Down</kbd><br />
                  <span className="font-bold text-slate-200">모바일 조작</span>: 아래의 큰 파란색 점프 버튼을 누르거나 캔버스를 터치하세요.
                </div>
                
                <div className="flex gap-2 w-full sm:w-auto">
                  {gameState === "PLAYING" ? (
                    <button
                      onClick={triggerJump}
                      className="flex-1 sm:flex-initial group relative inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 px-10 py-4 text-lg font-black text-white shadow-lg hover:from-blue-600 hover:to-indigo-700 transition-all active:scale-95 duration-100 cursor-pointer text-center"
                    >
                      JUMP! (점프) 🐧
                    </button>
                  ) : (
                    <button
                      onClick={startGame}
                      className="flex-1 sm:flex-initial group relative inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-10 py-4 text-lg font-black text-white shadow-lg hover:from-emerald-600 hover:to-teal-700 transition-all active:scale-95 duration-100 cursor-pointer text-center"
                    >
                      게임 시작하기 🎮
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 게임 오버 점수 전송 폼 */}
            {gameState === "GAMEOVER" && (
              <div className="bg-gradient-to-br from-indigo-950/80 to-slate-900 border border-blue-500/30 rounded-3xl p-6 shadow-xl animate-fade-in">
                <h3 className="text-xl font-bold text-blue-300 mb-2 flex items-center gap-2">
                  🏆 리더보드에 펭귄 점수 등록하기
                </h3>
                <p className="text-sm text-slate-400 mb-4">
                  이번 게임에서 얻은 {score}점을 리더보드에 기록하세요! 다른 플레이어와 랭킹을 겨뤄보세요.
                </p>
                <form onSubmit={handleScoreSubmit} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="펭귄 닉네임 입력 (예: 황제펭귄)"
                    className="flex-grow bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl px-6 py-3 shadow transition-colors disabled:bg-slate-700 disabled:text-slate-500"
                  >
                    {isSubmitting ? "등록 중..." : "점수 등록 🚀"}
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* 오른쪽 컬럼: 리더보드 & Supabase SQL 에디터 코드 */}
          <div className="bg-slate-800/80 backdrop-blur-xl border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl p-6">
            
            {/* 탭 헤더 */}
            <div className="flex border-b border-slate-700 mb-6">
              <button
                onClick={() => setActiveTab("leaderboard")}
                className={`flex-1 pb-3 text-sm font-bold border-b-2 transition-colors ${
                  activeTab === "leaderboard"
                    ? "border-blue-500 text-blue-400"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                🏆 명예의 전당 (리더보드)
              </button>
              <button
                onClick={() => setActiveTab("sql")}
                className={`flex-1 pb-3 text-sm font-bold border-b-2 transition-colors ${
                  activeTab === "sql"
                    ? "border-blue-500 text-blue-400"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                ⚙️ Supabase SQL 설정
              </button>
            </div>

            {/* 탭 1: 리더보드 */}
            {activeTab === "leaderboard" && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-400">데이터베이스 연결 상태:</span>
                  {dbStatus === "connected" ? (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      ● Supabase 연결됨
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20" title="Supabase 환경 변수가 비어 있거나 연결에 실패하여 LocalStorage 모드로 작동 중입니다.">
                      ▲ 로컬 브라우저 저장 모드
                    </span>
                  )}
                </div>

                <div className="bg-slate-900/60 rounded-2xl border border-slate-700/50 overflow-hidden divide-y divide-slate-800">
                  {leaderboard.length > 0 ? (
                    leaderboard.map((entry, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center justify-between p-3.5 transition-colors ${
                          idx === 0
                            ? "bg-amber-500/5 hover:bg-amber-500/10"
                            : idx === 1
                            ? "bg-slate-300/5 hover:bg-slate-300/10"
                            : idx === 2
                            ? "bg-amber-700/5 hover:bg-amber-700/10"
                            : "hover:bg-slate-800/40"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${
                              idx === 0
                                ? "bg-yellow-400 text-yellow-950"
                                : idx === 1
                                ? "bg-slate-300 text-slate-950"
                                : idx === 2
                                ? "bg-amber-600 text-amber-95"
                                : "bg-slate-850 text-slate-400"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span className="font-bold text-sm text-slate-200">
                            {entry.player_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-base font-extrabold text-blue-400">
                            {entry.score} <span className="text-xs text-slate-500 font-normal">점</span>
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-8 text-center text-slate-500 text-sm">
                      등록된 랭킹 정보가 없습니다. 첫 랭커가 되어 보세요!
                    </div>
                  )}
                </div>

                <button
                  onClick={fetchLeaderboard}
                  className="w-full bg-slate-700/50 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl py-2.5 border border-slate-650 transition-colors text-xs cursor-pointer text-center"
                >
                  🔄 랭킹 정보 새로고침
                </button>
              </div>
            )}

            {/* 탭 2: SQL 스크립트 복사 */}
            {activeTab === "sql" && (
              <div className="space-y-4">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Supabase 대시보드의 <strong>SQL Editor</strong>에 아래 스크립트를 붙여넣고 <strong>Run</strong> 버튼을 눌러 점수를 기록할 테이블과 RLS(보안 규칙) 정책을 만드세요.
                </p>

                <div className="relative">
                  <pre className="bg-slate-900 rounded-xl p-3.5 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-[300px] border border-slate-800">
                    {sqlQuery}
                  </pre>
                  <button
                    onClick={copyToClipboard}
                    className="absolute top-2 right-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded px-2.5 py-1.5 transition-colors cursor-pointer"
                  >
                    {isCopied ? "복사 완료! ✔" : "SQL 복사 📋"}
                  </button>
                </div>

                <div className="bg-blue-950/40 border border-blue-900/50 rounded-xl p-3 text-xs text-blue-300 leading-relaxed">
                  <strong>💡 팁:</strong> RLS가 비활성화되어 있거나 정책이 없으면 프론트엔드에서 데이터를 읽고 쓰는 데 오류가 발생할 수 있습니다. 위 정책은 누구나 자유롭게 명예의 전당에 점수를 등록할 수 있는 전체 허용(Public) 권한을 설정합니다.
                </div>
              </div>
            )}

          </div>

        </div>

      </div>
    </div>
  );
}
