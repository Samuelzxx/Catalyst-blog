#include<bits/stdc++.h>
#include<windows.h>
using namespace std;
#define pu 104
int p[pu+1],p1,p2,dp[pu+1],com[5][14][3],memory[105];
char pl;
struct joker{
	int flower;
	int number;
}a[pu+1],b[pu+1];
inline int read(){
	int x=0,f=1,t=0;
	char ch=getchar();
	while(ch!='\n'){
		if(ch<'0'||ch>'9'){
			if(ch=='-'){
				f=-1;
			}	
		}
		if(ch>='0'&&ch<='9'){
			t=1;
			x=(x<<1)+(x<<3)+(ch^48);
		}
		ch=getchar();
	}
	if(t==0){
		return -1;
	}
	return x*f;
}
void mainpuker(){
	int k=0;
	for(int i=1;i<=4;i++){
		for(int j=1;j<=13;j++){
			b[++k].flower=i;
			b[k].number=j;
			b[++k].flower=i;
			b[k].number=j;
		}
	}
}
void puker(){
	p1=p2=0;
	for(int i=1;i<=pu;i++){
		p[i]=i;
	}
	memset(com,0,sizeof(com));
	memset(memory,0,sizeof(memory));
	memset(dp,0,sizeof(dp));
	srand(time(0));
	int n=pu;
	while(n){
		int f=rand()%n+1;
		a[p[f]].flower=b[n].flower;
		a[p[f]].number=b[n].number;
		n--;
		for(int i=f;i<=n;i++){
			p[i]=p[i+1];
		}
	}
}
void out(int x){
	switch(a[x].flower){
		case 1:{
			cout<<"黑桃"; 
			break;
		}
		case 2:{
			cout<<"红心"; 
			break;
		}
		case 3:{
			cout<<"梅花";
			break;
		}
		case 4:{
			cout<<"方块";
			break;
		}
	}
	switch(a[x].number){
		case 1:{
			cout<<"A"<<endl;
			break;
		}
		case 11:{
			cout<<"J"<<endl;
			break;
		}
		case 12:{
			cout<<"Q"<<endl;
			break;
		}
		case 13:{
			cout<<"K"<<endl;
			break;
		}	
	}
	if(a[x].number>=2&&a[x].number<=10){
		cout<<a[x].number<<endl;
	}
}
bool pd(int x,int y){
	if(a[x].flower==a[y].flower&&a[x].number==a[y].number){
		dp[x]=dp[y]=1;
		return true;
	}
	return false;
}
void out2(){
	int k=0;
	for(int i=1;i<=8;i++){
		for(int j=1;j<=13;j++){
			cout<<setw(5)<<++k;
		}
		cout<<endl;
		for(int j=1;j<=13;j++){
			cout<<setw(5)<<dp[k-13+j];
		}
		cout<<endl;
	}
}
bool play(){
	puker();
	int turn=1,puke=pu;
	while(puke&&p1<=(pu/2)&&p2<=(pu/2)){
		int x,y;
		if(turn){
			cout<<" > player "<<p1<<" : "<<p2<<" computer   "<<endl;
			out2();
			x=read();
			while(dp[x]||x>pu||x<1){
				if(dp[x]){
					cout<<"请勿翻开已配对的牌"<<endl;
				}
				else{
					if(x>pu){
						cout<<"牌号过大"<<endl;
					}
					else{
						if(x!=-1){
							cout<<"牌号过小"<<endl;
						}
					}
				} 
				x=read();
			}
			out(x);
			y=read();
			while(dp[y]||y==x||y>pu||y<1){
				if(dp[y]){
					cout<<"请勿翻开已配对的牌"<<endl;
				}
				else{
					if(y==x){
						cout<<"请勿翻开与上一张相同的牌"<<endl;
					}
					else{
						if(y>pu){
							cout<<"牌号过大"<<endl;
						}
						else{
							if(y!=-1){
								cout<<"牌号过小"<<endl;
							}
						}
					}
				}
				y=read();
			}
			out(y);
		}
		else{
			cout<<"   player "<<p1<<" : "<<p2<<" computer < "<<endl;
			out2();
			int comt=0;
			for(int i=1;i<=4;i++){
				for(int j=1;j<=13;j++){
					if(com[i][j][0]==2&&!dp[com[i][j][1]]&&!dp[y=com[i][j][2]]){
						x=com[i][j][1];
						y=com[i][j][2];
						comt=1;
						cout<<x<<endl;
						out(x);
						cout<<y<<endl;
						out(y);
						break;
					}
					if(comt){
						break;
					}
				}
			}
			if(!comt){
				x=rand()%104+1;
				while(dp[x]||memory[x]){
					x=rand()%104+1;
				}
				cout<<x<<endl;
				out(x);
				if(com[a[x].flower][a[x].number][1]!=x&&com[a[x].flower][a[x].number][0]&&!dp[com[a[x].flower][a[x].number][1]]){
					y=com[a[x].flower][a[x].number][1];
				}
				else{
					y=rand()%104+1;
					while(x==y||dp[y]||memory[y]){
						y=rand()%104+1;
					}
				}
				cout<<y<<endl;
				out(y);
			}
		}
		if(pd(x,y)){
			cout<<"得分！"<<endl;
			if(turn){
				p1+=2;
			}
			else{
				p2+=2;
			}
			puke-=2;
		}
		else{
			cout<<"未得分"<<endl;
			turn=!turn;
			memory[x]=memory[y]=1;
			if(com[a[x].flower][a[x].number][com[a[x].flower][a[x].number][0]]!=x){
				com[a[x].flower][a[x].number][0]++;
				com[a[x].flower][a[x].number][com[a[x].flower][a[x].number][0]]=x;
			}
			if(com[a[y].flower][a[y].number][com[a[y].flower][a[y].number][0]]!=y){
				com[a[y].flower][a[y].number][0]++;
				com[a[y].flower][a[y].number][com[a[y].flower][a[y].number][0]]=y;
			}
		}
		system("pause");
		system("cls");
	}
	cout<<"player "<<p1<<" : "<<p2<<" computer"<<endl;
	if(p1>p2){
		cout<<"player wins!"<<endl;
	}
	if(p1==p2){
		cout<<"平局"<<endl;
	}
	if(p1<p2){
		cout<<"computer wins!"<<endl;
	}
	cout<<"Do you want to play again?"<<endl;
	cin>>pl;
	if(pl=='n'){
		return false;
	}
	return true;
}
int main(){
	//freopen(".in","r",stdin);
	//freopen(".out","w",stdout);
	mainpuker();
	while(play()){
		system("cls");
	}
	return 0;
}

